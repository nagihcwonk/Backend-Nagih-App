import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service'
import { RegisterDto, LoginDto } from './dto/auth.dto';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email sudah terdaftar');

    const hashed = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: { name: dto.name, email: dto.email, password: hashed },
    });

    const token = this.generateToken(Number(user.id), user.email);
    await this.saveSession(Number(user.id), token);

    return {
      message: 'Registrasi berhasil',
      data: {
        access_token: token,
        user: { 
          id: Number(user.id), 
          name: user.name, 
          email: user.email 
        },
      },
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Email atau password salah');

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) throw new UnauthorizedException('Email atau password salah');

    const token = this.generateToken(Number(user.id), user.email);
    await this.saveSession(Number(user.id), token);

    return {
      message: 'Login berhasil',
      data: {
        access_token: token,
        user: {
          id: Number(user.id),
          name: user.name,
          email: user.email,
          needsOnboarding: !user.is_on_boarded,
        },
      },
    };
  }

  async logout(token: string) {
    await this.prisma.session.deleteMany({ where: { token } });
    return { message: 'Logout berhasil', data: null };
  }

  private generateToken(userId: number, email: string) {
    return this.jwtService.sign({ sub: userId, email });
  }

  private async saveSession(userId: number, token: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 hari

    await this.prisma.session.create({ data: { user_id: userId, token, expires_at: expiresAt } });
  }

  private sanitize(user: any) {
    const { password, ...rest } = user;
    return rest;
  }
}