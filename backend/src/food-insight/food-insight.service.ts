import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

@Injectable()
export class FoodInsightService {
  constructor(private prisma: PrismaService) {}

  private getWeekStart(): Date {
    const now = new Date()
    const weekStart = new Date(now)
    weekStart.setDate(now.getDate() - 7)
    weekStart.setHours(0, 0, 0, 0)
    return weekStart
  }

  async getInsight(userId: number) {
    const weekStart = this.getWeekStart()

    // ==================== EAT OUT & TASTE PROFILE ====================

    const eatOutWeekHistory = await this.prisma.eatOutHistory.findMany({
      where:   { user_id: userId, created_at: { gte: weekStart } },
      include: { eatOut: true },
      orderBy: { created_at: 'desc' },
    })

    // ==================== COOK SELF ====================

    const cookSelfWeekHistory = await this.prisma.cookSelfHistory.findMany({
      where:   { user_id: userId, created_at: { gte: weekStart } },
      include: {
        masterRecipe: true, // 👈 ganti dari recipe
        userRecipe:   true, // 👈 tambah ini
      },
      orderBy: { created_at: 'desc' },
    })

    // ==================== TOP MAKANAN MINGGU INI ====================

    const foodCount: Record<string, any> = {}

    // Dari eat out
    for (const h of eatOutWeekHistory) {
      const uuid = h.eatOut.eat_out_uuid
      if (!foodCount[uuid]) {
        foodCount[uuid] = {
          title:     h.eatOut.title,
          count:     0,
          uuid,
          image_url: h.eatOut.image_url,
          source:    'eat_out',
        }
      }
      foodCount[uuid].count++
    }

    // Dari cook self
    for (const h of cookSelfWeekHistory) {
      const rec     = h.masterRecipe ?? h.userRecipe
      if (!rec) continue

      const uuid    = rec.recipe_uuid
      const title   = h.masterRecipe
        ? h.masterRecipe.title
        : ((h.userRecipe?.recipes as any[])?.[0]?.title ?? 'Resep')
      const image   = h.masterRecipe
        ? h.masterRecipe.image_url
        : ((h.userRecipe?.recipes as any[])?.[0]?.image?.thumbnail ?? null)

      if (!foodCount[uuid]) {
        foodCount[uuid] = { title, count: 0, uuid, image_url: image, source: 'cook_self' }
      }
      foodCount[uuid].count++
    }

    const topFoods = Object.values(foodCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    // ==================== FLAVOR PROFILE DARI LIKES ====================

    const eatOutLikes = await this.prisma.eatOutLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: { eatOut: true },
    })

    const cookSelfLikes = await this.prisma.cookSelfLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: {
        masterRecipe: true, // 👈 ganti dari recipe
        userRecipe:   true,
      },
    })

    const avgScores = { pedas: 0, gurih: 0, berkuah: 0, manis: 0, toleransi_aroma: 0 }
    let totalForAvg = 0

    for (const l of eatOutLikes) {
      avgScores.pedas           += l.eatOut.score_pedas
      avgScores.gurih           += l.eatOut.score_gurih
      avgScores.berkuah         += l.eatOut.score_berkuah
      avgScores.manis           += l.eatOut.score_manis
      avgScores.toleransi_aroma += l.eatOut.score_toleransi_aroma
      totalForAvg++
    }

    for (const l of cookSelfLikes) {
      const flavour = l.masterRecipe
        ? l.masterRecipe.flavour as any
        : ((l.userRecipe?.recipes as any[])?.[0]?.flavour ?? null)
      if (flavour) {
        avgScores.pedas           += flavour.pedas                ?? 0
        avgScores.gurih           += flavour.gurih                ?? 0
        avgScores.berkuah         += flavour.berkuah              ?? 0
        avgScores.manis           += flavour.manis                ?? 0
        avgScores.toleransi_aroma += flavour.toleransi_aroma_kuat ?? 0
        totalForAvg++
      }
    }

    if (totalForAvg > 0) {
      avgScores.pedas           /= totalForAvg
      avgScores.gurih           /= totalForAvg
      avgScores.berkuah         /= totalForAvg
      avgScores.manis           /= totalForAvg
      avgScores.toleransi_aroma /= totalForAvg
    }

    // ==================== AKTIVITAS PER HARI ====================

    const dayActivity = { sun: 0, mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0 }
    const dayKeys     = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

    for (const h of eatOutWeekHistory) {
      dayActivity[dayKeys[new Date(h.created_at).getDay()]]++
    }
    for (const h of cookSelfWeekHistory) {
      dayActivity[dayKeys[new Date(h.created_at).getDay()]]++
    }

    // ==================== STATS PER MODE ====================

    const [
      totalRecommend,
      eatOutCount,
      tasteProfileCount,
      cookSelfCount,
      totalLikeAll,
      totalUniqueAll,
    ] = await Promise.all([
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, action: { in: ['view', 'recommend'] } },
      }),
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, created_at: { gte: weekStart }, mode: 'eat_out' },
      }),
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, created_at: { gte: weekStart }, mode: 'taste_profile' },
      }),
      this.prisma.cookSelfHistory.count({
        where: { user_id: userId, created_at: { gte: weekStart } },
      }),
      // Total like semua mode
      Promise.all([
        this.prisma.eatOutLike.count({ where: { user_id: userId, is_liked: true } }),
        this.prisma.cookSelfLike.count({ where: { user_id: userId, is_liked: true } }),
      ]).then(([a, b]) => a + b),
      // Total unique food semua mode
      Promise.all([
        this.prisma.eatOutHistory.groupBy({ by: ['eat_out_id'], where: { user_id: userId } }),
        this.prisma.cookSelfHistory
          .groupBy({ by: ['master_recipe_id'], where: { user_id: userId, master_recipe_id: { not: null } } })
          .then(r => r.length),
        this.prisma.cookSelfHistory
          .groupBy({ by: ['user_recipe_id'], where: { user_id: userId, user_recipe_id: { not: null } } })
          .then(r => r.length),
      ]).then(([eatOut, master, user]) => eatOut.length + master + user),
    ])

    const totalWeekInteractions = eatOutWeekHistory.length + cookSelfWeekHistory.length

    return {
      message: 'Insight AI pola makan',
      data: {
        summary: {
          total_recommend:   totalRecommend,
          total_like:        totalLikeAll,
          total_unique_food: totalUniqueAll,
        },
        week: {
          total_interactions: totalWeekInteractions,
          top_foods:          topFoods,
          day_activity:       dayActivity,
        },
        flavor_profile: {
          pedas:           Math.round(avgScores.pedas * 10),
          gurih:           Math.round(avgScores.gurih * 10),
          berkuah:         Math.round(avgScores.berkuah * 10),
          manis:           Math.round(avgScores.manis * 10),
          toleransi_aroma: Math.round(avgScores.toleransi_aroma * 10),
        },
        insights: this.generateInsights(avgScores),
        modes: {
          eat_out:       { active: eatOutCount > 0,       total_interactions: eatOutCount },
          taste_profile: { active: tasteProfileCount > 0, total_interactions: tasteProfileCount },
          cook_self:     { active: cookSelfCount > 0,     total_interactions: cookSelfCount },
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