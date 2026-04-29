import { Injectable, Logger } from '@nestjs/common'
import { MailerService } from '@nestjs-modules/mailer'

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)

  constructor(private mailer: MailerService) {}

  async sendOtp(email: string, name: string, code: string) {
    await this.mailer.sendMail({
      to:      email,
      subject: 'Kode Verifikasi NAGIH',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08)">
          <div style="background:#E53935;padding:32px 24px;text-align:center">
            <h1 style="color:#fff;margin:0;font-size:28px;font-weight:800;letter-spacing:2px">NAGIH</h1>
            <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:13px">Aplikasi Rekomendasi Jajanan Indonesia</p>
          </div>
          <div style="padding:32px 28px">
            <p style="font-size:16px;color:#333">Halo, <strong>${name}</strong>! 👋</p>
            <p style="font-size:14px;color:#666;line-height:1.6">Gunakan kode verifikasi berikut untuk mengaktifkan akunmu:</p>
            <div style="background:#FFF3E0;border:2px dashed #E53935;border-radius:12px;padding:24px;text-align:center;margin:24px 0">
              <div style="font-size:12px;color:#E53935;font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">Kode Verifikasi</div>
              <div style="font-size:42px;font-weight:800;color:#E53935;letter-spacing:10px;font-family:monospace">${code}</div>
              <div style="font-size:12px;color:#999;margin-top:8px">Berlaku selama 10 menit</div>
            </div>
            <div style="background:#FFF8E1;border-left:3px solid #FFB300;border-radius:4px;padding:12px 16px;font-size:13px;color:#795548">
              ⚠️ Jangan bagikan kode ini kepada siapapun, termasuk tim NAGIH.
            </div>
          </div>
          <div style="background:#f9f9f9;padding:20px 28px;text-align:center;border-top:1px solid #eee">
            <p style="font-size:12px;color:#aaa;margin:0">© 2026 NAGIH · Semua hak dilindungi</p>
          </div>
        </div>
      `,
    })
  }
}