import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OpenaiService } from '../openai/openai.service';
import { SubmitOnboardingDto } from './dto/onboarding.dto';
import { ONBOARDING_QUESTIONS } from './onboarding.questions';
import { TasteProfileService } from '@/taste-profile/taste-profile.service';

@Injectable()
export class OnboardingService {
  constructor(
    private prisma: PrismaService,
    private openai: OpenaiService,
    private tasteProfileService: TasteProfileService,
  ) {}

  getQuestions() {
    return ONBOARDING_QUESTIONS;
  }

  async submitOnboarding(userId: number, dto: SubmitOnboardingDto) {
    const existing = await this.prisma.onboarding.findUnique({ where: { user_id: userId } })
    if (existing?.completed) throw new BadRequestException('Onboarding sudah selesai')
  
    const formattedAnswers = dto.answers.map((answerIndex, i) => ({
      question: ONBOARDING_QUESTIONS[i].question,
      answer:   ONBOARDING_QUESTIONS[i].options[answerIndex],
    }))
  
    // Simpan jawaban dulu — ini tidak boleh gagal
    await this.prisma.onboarding.upsert({
      where:  { user_id: userId },
      create: { user_id: userId, answers: formattedAnswers, completed: true },
      update: { answers: formattedAnswers, completed: true },
    })
  
    // Coba kalibrasi AI — kalau gagal pakai fallback
    let result: any
    let aiSuccess = true
  
    try {
      result = await this.calibrateWithAI(userId, formattedAnswers)
    } catch (error) {
      console.error('AI calibration failed:', error)
      aiSuccess = false
  
      const fallbackData = {
        taste_type:            ['Belum dikalibrasi'],
        spicy:                 5,
        savory:                5,
        bear_fruit:            5,
        sweet:                 5,
        strong_odor_tolerance: 5,
        precision_eater:       'Profil rasa sedang diproses',
        comfort_seeker:        'Profil rasa sedang diproses',
        social_risk_taker:     'Profil rasa sedang diproses',
        snack_recommendations: [],
        summary_ai:            'Kalibrasi AI sedang tidak tersedia, profil akan diperbarui nanti',
      }

      await this.prisma.tastePalette.upsert({
        where:  { user_id: userId },
        create: { user_id: userId, ...fallbackData },
        update: { ...fallbackData }, // 👈 update juga pakai data yang sama
      })
  
      result = {
        message_ai: 'Kalibrasi AI sedang tidak tersedia',
        ai_pending:  true,
      }
    }
  
    // Tetap set is_on_boarded = true agar user bisa lanjut pakai app
    await this.prisma.user.update({
      where: { id: userId },
      data:  { is_on_boarded: true },
    })

    if (aiSuccess) {
      // Ambil taste palette yang baru saja disimpan
      const tastePalette = await this.prisma.tastePalette.findUnique({
        where: { user_id: userId }
      })
      if (tastePalette) {
        await this.tasteProfileService.generateForUser(userId, tastePalette)
      }
    }
  
    return {
      message:    'Onboarding selesai!',
      ai_success: aiSuccess,
      data:       result,
      ...(
        !aiSuccess && {
          warning: 'Kalibrasi AI sedang tidak tersedia. Profil rasa kamu akan diperbarui otomatis nanti.'
        }
      ),
    }
  }

  async resetOnboarding(userId: number) {
    // Cek apakah user sudah pernah onboarding
    const existing = await this.prisma.onboarding.findUnique({
      where: { user_id: userId }
    })
  
    if (!existing) {
      throw new BadRequestException('User belum pernah melakukan onboarding')
    }
  
    // Reset onboarding — set completed jadi false
    await this.prisma.onboarding.update({
      where: { user_id: userId },
      data: {
        completed: false,
        answers: [],
      }
    })
  
    // Reset is_on_boarded di user
    await this.prisma.user.update({
      where: { id: userId },
      data: { is_on_boarded: false }
    })
  
    // Hapus taste palette lama
    await this.prisma.tastePalette.deleteMany({
      where: { user_id: userId }
    })
  
    return {
      message: 'Onboarding berhasil direset, silakan ulangi onboarding',
      data: null
    }
  }

  private async calibrateWithAI(userId: number, answers: any[]) {
    const prompt = `
      Kamu adalah AI food taste calibrator untuk aplikasi jajanan Indonesia bernama NAGIH.
  
      Berdasarkan jawaban onboarding user berikut, analisis dan buat Taste Palette Profile:
  
      ${answers.map((a, i) => `${i + 1}. ${a.question}\nJawaban: ${a.answer}`).join('\n\n')}
  
      Berikan response dalam format JSON berikut (tanpa markdown, langsung JSON):
      {
        "tipeSelera": {
          "tags": ["max 3 kata sifat rasa, contoh: Gurih, Pedas, Bold"],
          "summary": "<deskripsi 2-3 kalimat tentang karakter rasa user>",
          "labelBadges": [
            "<badge 1, contoh: Pedas Level Tinggi>",
            "<badge 2, contoh: Comfort Food>",
            "<badge 3, contoh: Precision Eater>",
            "<badge 4, contoh: Risk Taker>"
          ]
        },
        "dimensiRasa": {
          "pedas": {
            "nilai": <0-10>,
            "quote": "<quote singkat tentang pedas user, contoh: Pedas buat sensasi panas & rasa dua-duanya>"
          },
          "gurihSavory": {
            "nilai": <0-10>,
            "quote": "<quote singkat tentang gurih user>"
          },
          "berkuah": {
            "nilai": <0-10>,
            "quote": "<quote singkat tentang berkuah user>"
          },
          "manis": {
            "nilai": <0-10>,
            "quote": "<quote singkat tentang manis user>"
          },
          "toleransiAromaKuat": {
            "nilai": <0-10>,
            "quote": "<quote singkat tentang toleransi aroma user>"
          }
        },
        "insightAI": {
          "precisionEater": {
            "judul": "Precision Eater",
            "deskripsi": "<deskripsi 2-3 kalimat>"
          },
          "comfortSeeker": {
            "judul": "Comfort Seeker",
            "deskripsi": "<deskripsi 2-3 kalimat>"
          },
          "socialRiskTaker": {
            "judul": "Social Risk Taker",
            "deskripsi": "<deskripsi 2-3 kalimat>"
          }
        },
        "rekapJawaban": [
          {
            "nomor": 1,
            "labelJawaban": "<label singkat jawaban, contoh: Craving Loop>",
            "jawaban": "<jawaban user>",
            "tag": "<tag kategori, contoh: Gurih>",
            "tipe": "<tipe karakter, contoh: Social Risk Taker>"
          }
        ],
        "rekomendasiJajanan": [
          {"rank": 1, "name": "<nama jajanan>", "tag": "<kategori: Gurih/Manis/Pedas/dll>"},
          {"rank": 2, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 3, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 4, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 5, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 6, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 7, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 8, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 9, "name": "<nama jajanan>", "tag": "<kategori>"},
          {"rank": 10, "name": "<nama jajanan>", "tag": "<kategori>"}
        ],
        "summaryAI": "<ringkasan karakter rasa user dalam 2-3 kalimat>"
      }
    `
  
    const raw = await this.openai.chat(prompt)
  
    let parsed: any
    try {
      parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
    } catch {
      throw new BadRequestException('Gagal parse response AI')
    }
  
    // Simpan ke DB
    const tastePalette = await this.prisma.tastePalette.upsert({
      where: { user_id: userId },
      create: {
        user_id: userId,
        taste_type:             parsed.tipeSelera.tags,
        spicy:                  parsed.dimensiRasa.pedas.nilai,
        savory:                 parsed.dimensiRasa.gurihSavory.nilai,
        bear_fruit:             parsed.dimensiRasa.berkuah.nilai,
        sweet:                  parsed.dimensiRasa.manis.nilai,
        strong_odor_tolerance:  parsed.dimensiRasa.toleransiAromaKuat.nilai,
        precision_eater:        parsed.insightAI.precisionEater.deskripsi,
        comfort_seeker:         parsed.insightAI.comfortSeeker.deskripsi,
        social_risk_taker:      parsed.insightAI.socialRiskTaker.deskripsi,
        snack_recommendations:  parsed.rekomendasiJajanan,
        summary_ai:             parsed.summaryAI,
      },
      update: {
        taste_type:             parsed.tipeSelera.tags,
        spicy:                  parsed.dimensiRasa.pedas.nilai,
        savory:                 parsed.dimensiRasa.gurihSavory.nilai,
        bear_fruit:             parsed.dimensiRasa.berkuah.nilai,
        sweet:                  parsed.dimensiRasa.manis.nilai,
        strong_odor_tolerance:  parsed.dimensiRasa.toleransiAromaKuat.nilai,
        precision_eater:        parsed.insightAI.precisionEater.deskripsi,
        comfort_seeker:         parsed.insightAI.comfortSeeker.deskripsi,
        social_risk_taker:      parsed.insightAI.socialRiskTaker.deskripsi,
        snack_recommendations:  parsed.rekomendasiJajanan,
        summary_ai:             parsed.summaryAI,
      },
    })
  
    // Return format lengkap sesuai UI
    return {
      tipeSelera: {
        tags:        parsed.tipeSelera.tags,
        summary:     parsed.tipeSelera.summary,
        labelBadges: parsed.tipeSelera.labelBadges,
      },
      dimensiRasa: {
        pedas: {
          nilai: parsed.dimensiRasa.pedas.nilai,
          quote: parsed.dimensiRasa.pedas.quote,
        },
        gurihSavory: {
          nilai: parsed.dimensiRasa.gurihSavory.nilai,
          quote: parsed.dimensiRasa.gurihSavory.quote,
        },
        berkuah: {
          nilai: parsed.dimensiRasa.berkuah.nilai,
          quote: parsed.dimensiRasa.berkuah.quote,
        },
        manis: {
          nilai: parsed.dimensiRasa.manis.nilai,
          quote: parsed.dimensiRasa.manis.quote,
        },
        toleransiAromaKuat: {
          nilai: parsed.dimensiRasa.toleransiAromaKuat.nilai,
          quote: parsed.dimensiRasa.toleransiAromaKuat.quote,
        },
      },
      insightAI:          parsed.insightAI,
      rekapJawaban:       parsed.rekapJawaban,
      rekomendasiJajanan: parsed.rekomendasiJajanan,
      summaryAI:          parsed.summaryAI,
      tastePaletteId:     tastePalette.taste_palette_uuid,
    }
  }
}