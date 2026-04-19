import { Injectable, NotFoundException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { OpenaiService } from '../openai/openai.service'

@Injectable()
export class TasteProfileService {
  private readonly logger = new Logger(TasteProfileService.name)

  constructor(
    private prisma: PrismaService,
    private openai: OpenaiService,
  ) {}

  // ==================== GET REKOMENDASI ====================

  async getRecommendations(userId: number) {
    // Cek apakah user sudah onboarding
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada. Selesaikan onboarding terlebih dahulu.')
    }

    // Cek apakah ada rekomendasi yang masih valid
    const existing = await this.prisma.tasteProfileRecommendation.findUnique({
      where: { user_id: userId },
    })

    const now = new Date()
    if (existing && existing.expires_at > now) {
      // Masih valid → return dari DB
      return {
        message: 'Rekomendasi taste profile',
        data: {
          recommendations: existing.recommendations,
          generated_at:    existing.generated_at,
          expires_at:      existing.expires_at,
          from_cache:      true,
        },
      }
    }

    // Expired atau belum ada → generate baru
    const recommendations = await this.generateForUser(userId, tastePalette)

    return {
      message: 'Rekomendasi taste profile',
      data: {
        recommendations,
        generated_at: new Date(),
        expires_at:   new Date(Date.now() + 24 * 60 * 60 * 1000),
        from_cache:   false,
      },
    }
  }

  async getMyProfile(userId: number) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada. Selesaikan onboarding terlebih dahulu.')
    }
    return { message: 'Taste palette user', data: tastePalette }
  }

  async forceRefresh(userId: number) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada')
    }

    const recommendations = await this.generateForUser(userId, tastePalette)

    return {
      message: 'Rekomendasi berhasil diperbarui',
      data: {
        recommendations,
        generated_at: new Date(),
        expires_at:   new Date(Date.now() + 24 * 60 * 60 * 1000),
        from_cache:   false,
      },
    }
  }

  // ==================== GENERATE AI ====================

  async generateForUser(userId: number, tastePalette: any) {
    this.logger.log(`Generating recommendations for user ${userId}`)

    const prompt = this.buildPrompt(tastePalette)

    let recommendations: any[]

    try {
      const raw = await this.openai.chat(prompt)
      const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
      recommendations = parsed.rekomendasi
    } catch (error) {
      this.logger.error(`AI generation failed for user ${userId}:`, error)
      // Fallback ke snack_recommendations dari taste palette
      recommendations = (tastePalette.snack_recommendations as any[]) ?? []
    }

    // Simpan ke DB
    await this.prisma.tasteProfileRecommendation.upsert({
      where:  { user_id: userId },
      create: {
        user_id:         userId,
        recommendations,
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        recommendations,
        generated_at: new Date(),
        expires_at:   new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    })

    return recommendations
  }

  private buildPrompt(tastePalette: any): string {
    const tasteType = Array.isArray(tastePalette.taste_type)
      ? tastePalette.taste_type.join(', ')
      : tastePalette.taste_type

    return `
      Kamu adalah AI food recommender untuk aplikasi jajanan Indonesia bernama NAGIH.

      Berdasarkan profil rasa user berikut, rekomendasikan 10 makanan yang paling cocok:

      PROFIL RASA USER:
      - Tipe Selera: ${tasteType}
      - Level Pedas: ${tastePalette.spicy}/10
      - Level Gurih/Savory: ${tastePalette.savory}/10
      - Suka Berkuah: ${tastePalette.bear_fruit}/10
      - Level Manis: ${tastePalette.sweet}/10
      - Toleransi Aroma Kuat: ${tastePalette.strong_odor_tolerance}/10
      - Karakteristik: ${tastePalette.precision_eater ?? '-'}

      SUMMARY USER: ${tastePalette.summary_ai ?? '-'}

      Berikan 10 rekomendasi makanan Indonesia yang paling sesuai dengan profil rasa di atas.
      Response dalam format JSON (tanpa markdown, langsung JSON):
      {
        "rekomendasi": [
          {
            "rank": 1,
            "name": "<nama makanan>",
            "category": "<kategori: Sup/Nasi/Mie/Gorengan/dll>",
            "tag": "<tag rasa: Gurih/Pedas/Manis/dll>",
            "match_score": <persentase kecocokan 0-100>,
            "reason": "<alasan singkat kenapa cocok 1 kalimat>",
            "type_mood": "<salah satu dari: lelah/santai/semangat/stress/lapar_banget/senang>"
          }
        ]
      }
          `.trim()
  }

  // ==================== CRONJOB ====================

  async generateAllUsers() {
    this.logger.log('🕒 Starting daily taste profile generation...')

    // Ambil semua user yang sudah onboarding dan punya taste palette
    const users = await this.prisma.tastePalette.findMany({
      where: { deleted_at: null },
      select: { user_id: true, id: true },
    })

    this.logger.log(`Found ${users.length} users to process`)

    let success = 0
    let failed  = 0

    for (const user of users) {
      try {
        const tastePalette = await this.prisma.tastePalette.findUnique({
          where: { user_id: user.user_id },
        })
        if (!tastePalette) continue

        await this.generateForUser(Number(user.user_id), tastePalette)
        success++

        // Delay 1 detik antar user agar tidak rate limit
        await new Promise(resolve => setTimeout(resolve, 1000))
      } catch (error) {
        this.logger.error(`Failed to generate for user ${user.user_id}:`, error)
        failed++
      }
    }

    this.logger.log(`✅ Done: ${success} success, ${failed} failed`)
    return { success, failed, total: users.length }
  }
}