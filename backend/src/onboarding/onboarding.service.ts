import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OpenaiService } from '../openai/openai.service';
import { SubmitOnboardingDto } from './dto/onboarding.dto';
import { ONBOARDING_QUESTIONS } from './onboarding.questions';

@Injectable()
export class OnboardingService {
  constructor(
    private prisma: PrismaService,
    private openai: OpenaiService,
  ) {}

  getQuestions() {
    return ONBOARDING_QUESTIONS;
  }

  async submitOnboarding(userId: number, dto: SubmitOnboardingDto) {
    const existing = await this.prisma.onboarding.findUnique({ where: { user_id: userId } });
    if (existing?.completed) throw new BadRequestException('Onboarding sudah selesai');

    // Format jawaban
    const formattedAnswers = dto.answers.map((answerIndex, i) => ({
      question: ONBOARDING_QUESTIONS[i].question,
      answer: ONBOARDING_QUESTIONS[i].options[answerIndex],
    }));

    // Simpan jawaban onboarding
    await this.prisma.onboarding.upsert({
      where: { user_id: userId },
      create: { user_id: userId, answers: formattedAnswers, completed: true },
      update: { answers: formattedAnswers, completed: true },
    });

    // Kalibrasi AI
    const tastePalette = await this.calibrateWithAI(userId, formattedAnswers);

    // Update user isOnboarded
    await this.prisma.user.update({
      where: { id: userId },
      data: { is_on_boarded: true },
    });

    return { message: 'Onboarding selesai!', tastePalette };
  }

  private async calibrateWithAI(userId: number, answers: any[]) {
    const prompt = `
      Kamu adalah AI food taste calibrator untuk aplikasi jajanan Indonesia bernama NAGIH.

      Berdasarkan jawaban onboarding user berikut, analisis dan buat Taste Palette Profile:

      ${answers.map((a, i) => `${i + 1}. ${a.question}\nJawaban: ${a.answer}`).join('\n\n')}

      Berikan response dalam format JSON berikut (tanpa markdown, langsung JSON):
      {
        "tipeSelera": ["max 3 kata sifat rasa, contoh: Gurih, Pedas, Bold"],
        "dimensiRasa": {
          "pedas": <nilai 0-10>,
          "gurihSavory": <nilai 0-10>,
          "berbuah": <nilai 0-10>,
          "manis": <nilai 0-10>,
          "toleransiAromaKuat": <nilai 0-10>
        },
        "insight": {
          "precisionEater": "<deskripsi singkat 1-2 kalimat tentang kebiasaan makan user>",
          "comfortSeeker": "<deskripsi singkat 1-2 kalimat tentang comfort food user>",
          "socialRiskTaker": "<deskripsi singkat 1-2 kalimat tentang keberanian coba makanan baru>"
        },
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
    `;

    const raw = await this.openai.chat(prompt);

    let parsed: any;
    try {
      parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
    } catch {
      throw new BadRequestException('Gagal parse response AI');
    }

    // Simpan ke DB
    const tastePalette = await this.prisma.tastePalette.upsert({
      where: { user_id: userId },
      create: {
        user_id: userId,
        taste_type: parsed.tipeSelera,
        spicy: parsed.dimensiRasa.pedas,
        savory: parsed.dimensiRasa.gurihSavory,
        bear_fruit: parsed.dimensiRasa.berbuah,
        sweet: parsed.dimensiRasa.manis,
        strong_odor_tolerance: parsed.dimensiRasa.toleransiAromaKuat,
        precision_eater: parsed.insight.precisionEater,
        comfort_seeker: parsed.insight.comfortSeeker,
        social_risk_taker: parsed.insight.socialRiskTaker,
        snack_recommendations: parsed.rekomendasiJajanan,
        summary_ai: parsed.summaryAI,
      },
      update: {
        taste_type: parsed.tipeSelera,
        spicy: parsed.dimensiRasa.pedas,
        savory: parsed.dimensiRasa.gurihSavory,
        bear_fruit: parsed.dimensiRasa.berbuah,
        sweet: parsed.dimensiRasa.manis,
        strong_odor_tolerance: parsed.dimensiRasa.toleransiAromaKuat,
        precision_eater: parsed.insight.precisionEater,
        comfort_seeker: parsed.insight.comfortSeeker,
        social_risk_taker: parsed.insight.socialRiskTaker,
        snack_recommendations: parsed.rekomendasiJajanan,
        summary_ai: parsed.summaryAI,
      },
    });

    return tastePalette;
  }
}