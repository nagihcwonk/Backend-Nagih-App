import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OpenaiService } from '../openai/openai.service';
import { SubmitOnboardingDto } from './dto/onboarding.dto';
import { ONBOARDING_QUESTIONS } from './onboarding.questions';
import { TasteProfileService } from '@/taste-profile/taste-profile.service';
import { OpenaiOnboardingService } from '@/openai-onboarding/openai-onboarding.service';

@Injectable()
export class OnboardingService {
  constructor(
    private prisma: PrismaService,
    // private openai: OpenaiService,
    private openaionboarding: OpenaiOnboardingService,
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

    // Simpan jawaban dulu
    await this.prisma.onboarding.upsert({
      where:  { user_id: userId },
      create: { user_id: userId, answers: formattedAnswers, completed: true },
      update: { answers: formattedAnswers, completed: true },
    })

    let result: any
    let aiSuccess = true

    try {
      // 🚀 1 AI call untuk semuanya sekaligus
      result = await this.calibrateAndRecommendWithAI(userId, formattedAnswers)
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
        update: { ...fallbackData },
      })

      // Simpan fallback ke taste profile recommendation juga
      await this.prisma.tasteProfileRecommendation.upsert({
        where:  { user_id: userId },
        create: {
          user_id:         userId,
          recommendations: [],
          expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
        update: {
          recommendations: [],
          expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      })

      result = {
        message_ai: 'Kalibrasi AI sedang tidak tersedia',
        ai_pending:  true,
      }
    }

    // Set is_on_boarded = true
    await this.prisma.user.update({
      where: { id: userId },
      data:  { is_on_boarded: true },
    })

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
    const existing = await this.prisma.onboarding.findUnique({ where: { user_id: userId } })
    if (!existing) throw new BadRequestException('User belum pernah melakukan onboarding')

    await Promise.all([
      this.prisma.onboarding.update({
        where: { user_id: userId },
        data:  { completed: false, answers: [] },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data:  { is_on_boarded: false },
      }),
      this.prisma.tastePalette.deleteMany({ where: { user_id: userId } }),
      this.prisma.tasteProfileRecommendation.deleteMany({ where: { user_id: userId } }),
    ])

    return { message: 'Onboarding berhasil direset, silakan ulangi onboarding', data: null }
  }

  // ==================== SINGLE AI CALL ====================

  private async calibrateAndRecommendWithAI(userId: number, answers: any[]) {
    const answerText = answers.map((a, i) => `${i + 1}. ${a.answer}`).join('\n')
  
    const konteks = `
  Konteks pertanyaan (1-10):
  1=makanan saat lapar, 2=tekstur favorit, 3=level pedas, 4=kuah vs kering,
  5=toleransi aroma kuat (petai/jengkol/terasi), 6=manis vs gurih,
  7=comfort food saat stress, 8=eksplorasi makanan baru,
  9=waktu & suasana makan, 10=porsi & kenyang`
  
    // Prompt 1: Taste Palette + Insight + Rekap Jawaban
    const promptPalette = `
  Kamu adalah AI food taste calibrator NAGIH (aplikasi jajanan Indonesia).
  Analisis jawaban onboarding dan buat Taste Palette Profile yang personal.
  ${konteks}
  
  JAWABAN USER:
  ${answerText}
  
  Response JSON (tanpa markdown, langsung JSON):
  {
    "tipeSelera": {
      "tags": ["max 3 kata sifat rasa, contoh: Gurih, Pedas, Bold"],
      "summary": "<deskripsi karakter rasa user, 2-3 kalimat natural dan personal>",
      "labelBadges": ["<badge rasa 1>", "<badge rasa 2>", "<badge rasa 3>", "<badge rasa 4>"]
    },
    "dimensiRasa": {
      "pedas":              { "nilai": <0-10>, "quote": "<quote tentang hubungan user dengan rasa pedas>" },
      "gurihSavory":        { "nilai": <0-10>, "quote": "<quote tentang hubungan user dengan rasa gurih>" },
      "berkuah":            { "nilai": <0-10>, "quote": "<quote tentang preferensi kuah user>" },
      "manis":              { "nilai": <0-10>, "quote": "<quote tentang hubungan user dengan rasa manis>" },
      "toleransiAromaKuat": { "nilai": <0-10>, "quote": "<quote tentang toleransi user terhadap aroma kuat>" }
    },
    "insightAI": {
      "precisionEater":  { "judul": "Precision Eater",  "deskripsi": "<insight personal tentang kebiasaan & preferensi makan user, 2-3 kalimat>" },
      "comfortSeeker":   { "judul": "Comfort Seeker",   "deskripsi": "<insight personal tentang comfort food & suasana makan user, 2-3 kalimat>" },
      "socialRiskTaker": { "judul": "Social Risk Taker", "deskripsi": "<insight personal tentang keberanian eksplorasi makanan user, 2-3 kalimat>" }
    },
    "rekapJawaban": [
      { "nomor": 1, "labelJawaban": "<label kreatif 2-3 kata>", "jawaban": "<jawaban user>", "tag": "<tag rasa/karakter>", "tipe": "<tipe karakter>" },
      { "nomor": 2, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 3, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 4, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 5, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 6, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 7, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 8, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 9, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" },
      { "nomor": 10, "labelJawaban": "<label>", "jawaban": "<jawaban>", "tag": "<tag>", "tipe": "<tipe>" }
    ],
    "summaryAI": "<ringkasan karakter rasa yang personal, enak dibaca, 2-3 kalimat>"
  }`.trim()
  
    // Prompt 2: Rekomendasi makanan
    const promptRekomendasi = `
  Kamu adalah AI food recommender NAGIH (aplikasi jajanan Indonesia).
  Berdasarkan jawaban onboarding berikut, rekomendasikan makanan yang paling cocok.
  ${konteks}
  
  JAWABAN USER:
  ${answerText}
  
  Response JSON (tanpa markdown, langsung JSON):
  {
    "rekomendasiJajanan": [
      { "rank": 1, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 2, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 3, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 4, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 5, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 6, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 7, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 8, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 9, "name": "<nama jajanan>", "tag": "<kategori rasa>" },
      { "rank": 10, "name": "<nama jajanan>", "tag": "<kategori rasa>" }
    ],
    "rekomendasiTasteProfile": [
      { "rank": 1, "name": "<nama makanan spesifik>", "category": "<Sup/Nasi/Mie/dll>", "tag": "<Gurih/Pedas/Manis/dll>", "match_score": <0-100>, "reason": "<alasan yang relate dan personal, 1 kalimat>", "type_mood": "<lelah/santai/semangat/stress/lapar_banget/senang>" },
      { "rank": 2, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 3, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 4, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 5, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 6, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 7, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 8, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 9, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" },
      { "rank": 10, "name": "<nama makanan>", "category": "<kategori>", "tag": "<tag>", "match_score": <0-100>, "reason": "<alasan>", "type_mood": "<mood>" }
    ]
  }`.trim()
  
    // Jalankan 2 AI call PARALEL
    const startTime = Date.now()
    const [rawPalette, rawRekomendasi] = await Promise.all([
      this.openaionboarding.chat(promptPalette),
      this.openaionboarding.chat(promptRekomendasi),
    ])
    console.log(`⏱️ AI parallel duration: ${((Date.now() - startTime) / 1000).toFixed(2)}s`)
    
    let parsedPalette: any
    let parsedRekomendasi: any
  
    try {
      parsedPalette     = JSON.parse(rawPalette.replace(/```json|```/g, '').trim())
      parsedRekomendasi = JSON.parse(rawRekomendasi.replace(/```json|```/g, '').trim())
    } catch {
      // Coba extract JSON dari dalam teks kalau ada teks sebelum/sesudah JSON
      const extractJson = (str: string) => {
        const match = str.match(/\{[\s\S]*\}/)
        if (!match) throw new BadRequestException('Gagal parse response AI')
        return JSON.parse(match[0])
      }

      try {
        parsedPalette     = extractJson(rawPalette)
        parsedRekomendasi = extractJson(rawRekomendasi)
      } catch { 
        throw new BadRequestException('Gagal parse response AI')
      }
    }
  
    // Simpan ke DB paralel
    const [tastePalette] = await Promise.all([
      this.prisma.tastePalette.upsert({
        where:  { user_id: userId },
        create: {
          user_id:               userId,
          taste_type:            parsedPalette.tipeSelera.tags,
          spicy:                 parsedPalette.dimensiRasa.pedas.nilai,
          savory:                parsedPalette.dimensiRasa.gurihSavory.nilai,
          bear_fruit:            parsedPalette.dimensiRasa.berkuah.nilai,
          sweet:                 parsedPalette.dimensiRasa.manis.nilai,
          strong_odor_tolerance: parsedPalette.dimensiRasa.toleransiAromaKuat.nilai,
          precision_eater:       parsedPalette.insightAI.precisionEater.deskripsi,
          comfort_seeker:        parsedPalette.insightAI.comfortSeeker.deskripsi,
          social_risk_taker:     parsedPalette.insightAI.socialRiskTaker.deskripsi,
          snack_recommendations: parsedRekomendasi.rekomendasiJajanan,
          summary_ai:            parsedPalette.summaryAI,
        },
        update: {
          taste_type:            parsedPalette.tipeSelera.tags,
          spicy:                 parsedPalette.dimensiRasa.pedas.nilai,
          savory:                parsedPalette.dimensiRasa.gurihSavory.nilai,
          bear_fruit:            parsedPalette.dimensiRasa.berkuah.nilai,
          sweet:                 parsedPalette.dimensiRasa.manis.nilai,
          strong_odor_tolerance: parsedPalette.dimensiRasa.toleransiAromaKuat.nilai,
          precision_eater:       parsedPalette.insightAI.precisionEater.deskripsi,
          comfort_seeker:        parsedPalette.insightAI.comfortSeeker.deskripsi,
          social_risk_taker:     parsedPalette.insightAI.socialRiskTaker.deskripsi,
          snack_recommendations: parsedRekomendasi.rekomendasiJajanan,
          summary_ai:            parsedPalette.summaryAI,
        },
      }),
  
      this.prisma.tasteProfileRecommendation.upsert({
        where:  { user_id: userId },
        create: {
          user_id:         userId,
          recommendations: parsedRekomendasi.rekomendasiTasteProfile ?? [],
          expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
        update: {
          recommendations: parsedRekomendasi.rekomendasiTasteProfile ?? [],
          generated_at:    new Date(),
          expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      }),
    ])
  
    return {
      tipeSelera:              parsedPalette.tipeSelera,
      dimensiRasa:             parsedPalette.dimensiRasa,
      insightAI:               parsedPalette.insightAI,
      rekapJawaban:            parsedPalette.rekapJawaban,
      rekomendasiJajanan:      parsedRekomendasi.rekomendasiJajanan,
      rekomendasiTasteProfile: parsedRekomendasi.rekomendasiTasteProfile,
      summaryAI:               parsedPalette.summaryAI,
      tastePaletteId:          tastePalette.taste_palette_uuid,
    }
  }
}