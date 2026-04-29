import { Injectable, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { MailService } from '../mail/mail.service'

@Injectable()
export class OtpService {
  constructor(
    private prisma:   PrismaService,
    private mail:     MailService,
  ) {}

  async sendOtp(email: string, name: string): Promise<void> {
    // Hapus OTP lama yang belum dipakai
    await this.prisma.otpCode.deleteMany({
      where: { email, is_used: false }
    })

    // Generate 4 digit OTP
    const code = Math.floor(1000 + Math.random() * 9000).toString()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 menit

    await this.prisma.otpCode.create({
      data: { email, code, expires_at: expiresAt }
    })

    await this.mail.sendOtp(email, name, code)
  }

  async verifyOtp(email: string, code: string): Promise<boolean> {
    const otp = await this.prisma.otpCode.findFirst({
      where: {
        email,
        code,
        is_used:    false,
        expires_at: { gt: new Date() },
      },
      orderBy: { created_at: 'desc' },
    })

    if (!otp) throw new BadRequestException('Kode OTP tidak valid atau sudah expired')

    // Tandai OTP sudah dipakai
    await this.prisma.otpCode.update({
      where: { id: otp.id },
      data:  { is_used: true },
    })

    return true
  }
}