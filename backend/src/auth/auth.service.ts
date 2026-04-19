import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../../prisma/prisma.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import * as bcrypt from 'bcryptjs'
import { FirebaseService } from '@/firebase/firebase.service'
import { SocialLoginDto } from './dto/social-login.dto'
import * as crypto from 'crypto'


@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private firebaseService: FirebaseService,
  ) {}

  async socialLogin(dto: SocialLoginDto) {
    let decoded: any
    try {
      decoded = await this.firebaseService.verifyIdToken(dto.id_token)
    } catch (err) {
      throw new UnauthorizedException('Token Firebase tidak valid atau sudah expired')
    }
  
    try { // ✅ wrap sisanya dengan try-catch untuk lihat error
      const providerIds = decoded.firebase?.identities
      const isGoogle = providerIds?.['google.com']?.length > 0
      const isApple  = providerIds?.['apple.com']?.length > 0
      const isEmail  = providerIds?.['password']?.length > 0
  
      if (dto.provider === 'google' && !isGoogle) {
        throw new UnauthorizedException('Token bukan dari Google')
      }
      if (dto.provider === 'apple' && !isApple) {
        throw new UnauthorizedException('Token bukan dari Apple')
      }
  
      const firebaseUid = decoded.uid
      const email       = decoded.email ?? null
      const name        = decoded.name  ?? decoded.email?.split('@')[0] ?? 'User'
  
      const randomPassword = crypto.randomBytes(32).toString('hex')
      const hashedPassword = await bcrypt.hash(randomPassword, 10)
  
      const user = await this.prisma.user.upsert({
        where:  { firebase_uid: firebaseUid },
        update: { name, email },
        create: {
          firebase_uid: firebaseUid,
          email,
          name,
          password: hashedPassword,
          provider: dto.provider,
          status: 'active',
        },
      })
  
      const payload = { 
        sub: Number(user.id),  // ✅ convert BigInt ke Number
        email: user.email, 
        name: user.name 
      }
      const tokens = await this.generateTokens(Number(user.id), user.email)
      
      return {
        message: 'Login berhasil',
        data: {
          access_token: tokens.access_token,
          user: {
            id:       Number(user.id),  // ✅ convert juga di response
            name:     user.name,
            email:    user.email,
            provider: user.provider,
          },
        },
      }
    } catch (err) {
      throw err
    }
  }

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (exists) throw new ConflictException('Email sudah terdaftar')

    const hashedPassword = await bcrypt.hash(dto.password, 10)
    const user = await this.prisma.user.create({
      data: { 
        name: dto.name, 
        email: dto.email, 
        password: hashedPassword 
      },
    })

    const tokens = await this.generateTokens(Number(user.id), user.email)
    await this.saveRefreshToken(Number(user.id), tokens.refresh_token)
    return { message: 'Registrasi berhasil', data: tokens }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email, name: dto.name } })
    if (!user) throw new UnauthorizedException('Email atau password salah')

    if (user.provider !== null && user.provider !== '') {
      throw new UnauthorizedException(
        "Email ini terdaftar melalui Google. Silakan klik 'Lanjutkan dengan Google' untuk masuk."
      )
    }

    const isMatch = await bcrypt.compare(dto.password, user.password)
    if (!isMatch) throw new UnauthorizedException('Email atau password salah')

    const tokens = await this.generateTokens(Number(user.id), user.email)
    await this.saveRefreshToken(Number(user.id), tokens.refresh_token)

    return {
      message: 'Login berhasil',
      data: {
        ...tokens,
        user: { id: user.id, name: user.name, email: user.email },
      },
    }
  }

  async refresh(userId: number, refreshToken: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user?.refreshToken) throw new ForbiddenException('Akses ditolak')

    const isMatch = await bcrypt.compare(refreshToken, user.refreshToken)
    if (!isMatch) throw new ForbiddenException('Refresh token tidak valid')

    const tokens = await this.generateTokens(Number(user.id), user.email)
    await this.saveRefreshToken(Number(user.id), tokens.refresh_token)
    return { message: 'Token diperbarui', data: tokens }
  }

  async logout(userId: number) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    })
    return { message: 'Logout berhasil', data: null }
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, created_at: true },
    })
    return { message: 'Data user', data: user }
  }

  private async generateTokens(userId: number, email: string) {
    const payload = { sub: userId, email }
    const [access_token, refresh_token] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: process.env.JWT_ACCESS_EXPIRES as any,
      }),
      this.jwtService.signAsync(payload, {
        secret: process.env.JWT_REFRESH_SECRET,
        expiresIn: process.env.JWT_REFRESH_EXPIRES as any,
      }),
    ])
    return { access_token, refresh_token }
  }

  private async saveRefreshToken(userId: number, refreshToken: string) {
    const hashed = await bcrypt.hash(refreshToken, 10)
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: hashed },
    })
  }
}