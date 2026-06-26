import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../../prisma/prisma.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import * as bcrypt from 'bcryptjs'
import { FirebaseService } from '@/firebase/firebase.service'
import { SocialLoginDto } from './dto/social-login.dto'
import * as crypto from 'crypto'
import { OtpService } from '../otp/otp.service'
import { MailService } from '@/mail/mail.service'

@Injectable()
export class AuthService {
  constructor(
    private prisma:      PrismaService,
    private jwtService:  JwtService,
    private firebase:    FirebaseService,
    private otpService:  OtpService,
    private mailService:  MailService,
  ) {}

  // ==================== REGISTER → Kirim OTP ====================

  async register(dto: RegisterDto) {
    try {
      const exists = await this.prisma.user.findUnique({ where: { email: dto.email } })
      if (exists) throw new ConflictException('Email sudah terdaftar')
  
      const hashedPassword = await bcrypt.hash(dto.password, 10)
  
      const code = Math.floor(1000 + Math.random() * 9000).toString()
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000)
  
      await this.mailService.sendOtp(dto.email, dto.name, code)
  
      // Destructure hasil transaction — index 0 adalah user
      const [user] = await this.prisma.$transaction([
        this.prisma.user.create({
          data: {
            name:     dto.name,
            email:    dto.email,
            password: hashedPassword,
            status:   'pending',
          },
        }),
        this.prisma.otpCode.create({
          data: {
            email:      dto.email,
            code,
            expires_at: expiresAt,
          },
        }),
      ])
  
      return {
        message: 'Registrasi berhasil! Kode OTP telah dikirim ke email kamu.',
        data: {
          email:          user.email,
          is_on_boarded:  user.is_on_boarded,
        },
      }
    } catch (error) {
      console.error('Register error:', error)
      throw error
    }
  }

  // ==================== VERIFY OTP → Aktifkan akun ====================

  async verifyOtp(email: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { email } })
    if (!user) throw new BadRequestException('Email tidak ditemukan')

    if (user.status === 'active') {
      throw new BadRequestException('Akun sudah terverifikasi')
    }

    // Verifikasi OTP
    await this.otpService.verifyOtp(email, code)

    // Aktifkan akun
    await this.prisma.user.update({
      where: { email },
      data:  { status: 'active' },
    })

    // Auto login setelah verifikasi
    const tokens = await this.generateTokens(Number(user.id), user.email)
    await this.saveRefreshToken(Number(user.id), tokens.refresh_token)

    return {
      message: 'Email berhasil diverifikasi! Selamat datang di NAGIH 🎉',
      data: {
        ...tokens,
        user: {
          id:    Number(user.id),
          name:  user.name,
          email: user.email,
          is_on_boarded:  user.is_on_boarded,
        },
      },
    }
  }

  // ==================== RESEND OTP ====================

  async resendOtp(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } })
    if (!user) throw new BadRequestException('Email tidak ditemukan')

    if (user.status === 'active') {
      throw new BadRequestException('Akun sudah terverifikasi')
    }

    await this.otpService.sendOtp(email, user.name)

    return {
      message: 'Kode OTP baru telah dikirim ke email kamu',
      data:    { email },
    }
  }

  // ==================== LOGIN ====================

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email }
    })
    if (!user) throw new UnauthorizedException('Email atau password salah')

    // Cek akun sudah diverifikasi
    if (user.status === 'pending') {
      throw new UnauthorizedException(
        'Email belum diverifikasi. Silakan cek email kamu untuk kode OTP.'
      )
    }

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
        user: { 
          id: user.id, 
          name: user.name, 
          email: user.email,
          is_on_boarded:  user.is_on_boarded,
        },
      },
    }
  }

  // ==================== SOCIAL LOGIN ====================

  async socialLogin(dto: SocialLoginDto) {
    let decoded: any
    try {
      decoded = await this.firebase.verifyIdToken(dto.id_token)
    } catch {
      throw new UnauthorizedException('Token Firebase tidak valid atau sudah expired')
    }

    try {
      const providerIds = decoded.firebase?.identities
      const isGoogle    = providerIds?.['google.com']?.length > 0
      const isApple     = providerIds?.['apple.com']?.length > 0

      if (dto.provider === 'google' && !isGoogle) throw new UnauthorizedException('Token bukan dari Google')
      if (dto.provider === 'apple'  && !isApple)  throw new UnauthorizedException('Token bukan dari Apple')

      const firebaseUid    = decoded.uid
      const email          = decoded.email ?? null
      const name           = decoded.name ?? decoded.email?.split('@')[0] ?? 'User'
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
          status:   'active', // social login langsung aktif
        },
      })

      const tokens = await this.generateTokens(Number(user.id), user.email)

      return {
        message: 'Login berhasil',
        data: {
          access_token: tokens.access_token,
          user: {
            id:       Number(user.id),
            name:     user.name,
            email:    user.email,
            provider: user.provider,
            is_on_boarded: user.is_on_boarded
          },
        },
      }
    } catch (err) {
      throw err
    }
  }

  // ==================== REFRESH & LOGOUT ====================

  async refresh(userId: number, refreshToken: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user?.refreshToken) throw new ForbiddenException('Akses ditolak')

    const isMatch = await bcrypt.compare(refreshToken, user.refreshToken)
    if (!isMatch) throw new ForbiddenException('Refresh token tidak valid')

    const tokens = await this.generateTokens(Number(user.id), user.email)
    await this.saveRefreshToken(Number(user.id), tokens.refresh_token)
    return { message: 'Token diperbarui', data: tokens }
  }

  async logout(authHeader?: string) {
    const accessToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null

    if (!accessToken) {
      return { message: 'Logout berhasil', data: null }
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: number }>(accessToken, {
        secret: process.env.JWT_ACCESS_SECRET,
      })

      if (payload?.sub) {
        await this.prisma.user.updateMany({
          where: { id: payload.sub },
          data:  { refreshToken: null },
        })
      }
    } catch {
      // Logout dibuat idempotent agar aplikasi tetap bisa menghapus sesi lokal
      // meski access token sudah invalid atau user sudah terhapus dari database.
    }

    return { message: 'Logout berhasil', data: null }
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where:  { id: userId },
      select: { id: true, name: true, email: true, created_at: true },
    })
    return { message: 'Data user', data: user }
  }

  // ==================== HELPERS ====================

  private async generateTokens(userId: number, email: string) {
    const payload = { sub: userId, email }
    const [access_token, refresh_token] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret:    process.env.JWT_ACCESS_SECRET,
        expiresIn: process.env.JWT_ACCESS_EXPIRES as any,
      }),
      this.jwtService.signAsync(payload, {
        secret:    process.env.JWT_REFRESH_SECRET,
        expiresIn: process.env.JWT_REFRESH_EXPIRES as any,
      }),
    ])
    return { access_token, refresh_token }
  }

  private async saveRefreshToken(userId: number, refreshToken: string) {
    const hashed = await bcrypt.hash(refreshToken, 10)
    await this.prisma.user.update({
      where: { id: userId },
      data:  { refreshToken: hashed },
    })
  }
}
