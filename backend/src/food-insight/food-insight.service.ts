import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

@Injectable()
export class FoodInsightService {
  constructor(private prisma: PrismaService) {}

  private getWeekStart(): Date {
    const now = new Date()
    const day = now.getDay()
    const diff = now.getDate() - day + (day === 0 ? -6 : 1)
    const weekStart = new Date(now)
    weekStart.setDate(diff)
    weekStart.setHours(0, 0, 0, 0)
    return weekStart
  }

  async getInsight(userId: number) {
    const weekStart = this.getWeekStart()

    // Ambil history eat out minggu ini
    const eatOutHistory = await this.prisma.eatOutHistory.findMany({
      where: { user_id: userId, created_at: { gte: weekStart } },
      include: { eatOut: true },
      orderBy: { created_at: 'desc' },
    })

    // Hitung top makanan minggu ini
    const foodCount: Record<string, { title: string; count: number; uuid: string; image_url: string | null }> = {}
    for (const h of eatOutHistory) {
      const uuid = h.eatOut.eat_out_uuid
      if (!foodCount[uuid]) {
        foodCount[uuid] = {
          title: h.eatOut.title,
          count: 0,
          uuid,
          image_url: h.eatOut.image_url,
        }
      }
      foodCount[uuid].count++
    }

    const topFoods = Object.values(foodCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    // Ambil makanan yang di-like untuk analisis flavor
    const likedFoods = await this.prisma.eatOutLike.findMany({
      where: { user_id: userId, is_liked: true },
      include: { eatOut: true },
    })

    // Hitung rata-rata flavor score
    const avgScores = {
      pedas: 0,
      gurih: 0,
      berkuah: 0,
      manis: 0,
      toleransi_aroma: 0,
    }

    if (likedFoods.length > 0) {
      const total = likedFoods.length
      avgScores.pedas           = likedFoods.reduce((s, l) => s + l.eatOut.score_pedas, 0) / total
      avgScores.gurih           = likedFoods.reduce((s, l) => s + l.eatOut.score_gurih, 0) / total
      avgScores.berkuah         = likedFoods.reduce((s, l) => s + l.eatOut.score_berkuah, 0) / total
      avgScores.manis           = likedFoods.reduce((s, l) => s + l.eatOut.score_manis, 0) / total
      avgScores.toleransi_aroma = likedFoods.reduce((s, l) => s + l.eatOut.score_toleransi_aroma, 0) / total
    }

    // Hitung aktivitas per hari minggu ini (Mon-Sun)
    const dayActivity = { sun: 0, mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0 }
    const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
    for (const h of eatOutHistory) {
      const day = new Date(h.created_at).getDay()
      dayActivity[dayKeys[day]]++
    }

    // Stats keseluruhan
    const [totalRecommend, totalLike, totalUnique] = await Promise.all([
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, action: { in: ['view', 'recommend'] } },
      }),
      this.prisma.eatOutLike.count({
        where: { user_id: userId, is_liked: true },
      }),
      this.prisma.eatOutHistory
        .groupBy({ by: ['eat_out_id'], where: { user_id: userId } })
        .then(r => r.length),
    ])

    // Generate insight labels
    const insights = this.generateInsights(avgScores)

    // Profil rasa dalam persentase (skala 0-10 → 0-100%)
    const flavorProfile = {
      pedas:           Math.round(avgScores.pedas * 10),
      gurih:           Math.round(avgScores.gurih * 10),
      berkuah:         Math.round(avgScores.berkuah * 10),
      manis:           Math.round(avgScores.manis * 10),
      toleransi_aroma: Math.round(avgScores.toleransi_aroma * 10),
    }

    return {
      message: 'Insight AI pola makan',
      data: {
        summary: {
          total_recommend:   totalRecommend,
          total_like:        totalLike,
          total_unique_food: totalUnique,
        },
        week: {
          total_interactions: eatOutHistory.length,
          top_foods: topFoods,
          day_activity: dayActivity,
        },
        flavor_profile: flavorProfile,
        insights,
        // Placeholder untuk mode lain (nanti diisi saat tabel sudah ada)
        modes: {
          eat_out:       { active: true,  total_interactions: eatOutHistory.length },
          taste_profile: { active: false, total_interactions: 0 },
          cook_self:     { active: false, total_interactions: 0 },
        },
      },
    }
  }

  private generateInsights(scores: Record<string, number>) {
    const insights = []

    if (scores.pedas >= 7) {
      insights.push({
        type:        'Social Risk Taker',
        description: 'Kamu berani coba makanan pedas baru. NAGIH akan kasih pilihan eksplosif buat kamu!',
        color:       'red',
        icon:        '🌶️',
      })
    }

    if (scores.gurih >= 7) {
      insights.push({
        type:        'Comfort Seeker',
        description: 'Makanan nagih kamu cenderung gurih dan bikin kenyang. Cocok banget saat kamu lagi stress.',
        color:       'yellow',
        icon:        '🍜',
      })
    }

    if (scores.berkuah >= 7) {
      insights.push({
        type:        'Soup Lover',
        description: 'Kamu suka makanan berkuah dan hangat. Perfect buat hari hujan!',
        color:       'blue',
        icon:        '🍲',
      })
    }

    if (scores.manis >= 7) {
      insights.push({
        type:        'Sweet Tooth',
        description: 'Kamu punya selera manis yang tinggi. NAGIH akan rekomendasikan dessert terbaik!',
        color:       'pink',
        icon:        '🍮',
      })
    }

    if (scores.pedas < 4 && scores.manis < 4 && scores.gurih < 4) {
      insights.push({
        type:        'Precision Eater',
        description: 'Kamu punya pola makan yang konsisten. NAGIH akan prioritaskan tempat yang sudah terbukti cocok.',
        color:       'green',
        icon:        '🎯',
      })
    }

    // Default jika tidak ada insight yang cocok
    if (insights.length === 0) {
      insights.push({
        type:        'Food Explorer',
        description: 'Kamu suka eksplorasi berbagai jenis makanan. NAGIH akan terus rekomendasikan variasi baru!',
        color:       'purple',
        icon:        '🌟',
      })
    }

    return insights
  }
}