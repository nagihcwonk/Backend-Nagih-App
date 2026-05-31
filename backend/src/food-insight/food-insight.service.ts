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
        masterRecipe: true,
        userRecipe:   true,
      },
      orderBy: { created_at: 'desc' },
    })

    // ==================== TOP MAKANAN MINGGU INI ====================

    const foodCount: Record<string, any> = {}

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

    for (const h of cookSelfWeekHistory) {
      const rec   = h.masterRecipe ?? h.userRecipe
      if (!rec) continue

      const uuid  = rec.recipe_uuid
      const title = h.masterRecipe
        ? h.masterRecipe.title
        : ((h.userRecipe?.recipes as unknown as any[])?.[0]?.title ?? 'Resep')
      const image = h.masterRecipe
        ? h.masterRecipe.image_url
        : ((h.userRecipe?.recipes as unknown as any[])?.[0]?.image?.thumbnail ?? null)

      if (!foodCount[uuid]) {
        foodCount[uuid] = { title, count: 0, uuid, image_url: image, source: 'cook_self' }
      }
      foodCount[uuid].count++
    }

    const topFoodsSorted = Object.values(foodCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    const maxCount = topFoodsSorted.length > 0 ? topFoodsSorted[0].count : 1

    // Tambah bar_percent untuk UI chart
    const topFoods = topFoodsSorted.map(f => ({
      ...f,
      bar_percent: Math.round((f.count / maxCount) * 100),
    }))

    // ==================== FLAVOR PROFILE DARI LIKES ====================

    const eatOutLikes = await this.prisma.eatOutLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: { eatOut: true },
    })

    const cookSelfLikes = await this.prisma.cookSelfLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: {
        masterRecipe: true,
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
        : ((l.userRecipe?.recipes as unknown as any[])?.[0]?.flavour ?? null)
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

    // Flavor profile dengan label dan persentase untuk UI
    const flavorProfile = [
      {
        key:         'pedas',
        label:       'Pecinta Pedas',
        description: 'Kamu suka makanan pedas dan berbumbu kuat',
        icon:        '🌶️',
        percent:     Math.round(avgScores.pedas * 10),
      },
      {
        key:         'gurih',
        label:       'Suka Gurih',
        description: 'Dominan memilih hidangan berkuah dengan rasa gurih kuat',
        icon:        '🧂',
        percent:     Math.round(avgScores.gurih * 10),
      },
      {
        key:         'berkuah',
        label:       'Soup Lover',
        description: 'Kamu suka makanan berkuah dan hangat',
        icon:        '🍲',
        percent:     Math.round(avgScores.berkuah * 10),
      },
      {
        key:         'manis',
        label:       'Sweet Tooth',
        description: 'Kamu punya selera manis yang tinggi',
        icon:        '🍮',
        percent:     Math.round(avgScores.manis * 10),
      },
      {
        key:         'toleransi_aroma',
        label:       'Aroma Toleran',
        description: 'Kamu cukup toleran dengan makanan beraroma kuat',
        icon:        '👃',
        percent:     Math.round(avgScores.toleransi_aroma * 10),
      },
    ].filter(f => f.percent > 0)
     .sort((a, b) => b.percent - a.percent)

    // ==================== AKTIVITAS PER HARI (label Sen-Min) ====================

    const dayActivity = [
      { day: 'Sen', key: 'mon', count: 0 },
      { day: 'Sel', key: 'tue', count: 0 },
      { day: 'Rab', key: 'wed', count: 0 },
      { day: 'Kam', key: 'thu', count: 0 },
      { day: 'Jum', key: 'fri', count: 0 },
      { day: 'Sab', key: 'sat', count: 0 },
      { day: 'Min', key: 'sun', count: 0 },
    ]

    const dayMap: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 }

    for (const h of eatOutWeekHistory) {
      dayActivity[dayMap[new Date(h.created_at).getDay()]].count++
    }
    for (const h of cookSelfWeekHistory) {
      dayActivity[dayMap[new Date(h.created_at).getDay()]].count++
    }

    const maxDayCount = Math.max(...dayActivity.map(d => d.count), 1)
    const dayActivityWithPercent = dayActivity.map(d => ({
      ...d,
      bar_percent: Math.round((d.count / maxDayCount) * 100),
    }))

    // ==================== STATS PER MODE ====================

    const [
      totalRecommend,
      eatOutCount,
      tasteProfileCount,
      cookSelfCount,
      totalLikeAll,
      totalUniqueAll,
    ] = await Promise.all([
      // Total berapa kali user hit API rekomendasi (dari history taste_profile)
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, mode: 'taste_profile' },
      }),
      this.prisma.eatOutLike.count({
        where: { user_id: userId, is_liked: true, mode: 'eat_out' },
      }),
      this.prisma.eatOutLike.count({
        where: { user_id: userId, is_liked: true, mode: 'taste_profile' },
      }),
      this.prisma.cookSelfLike.count({
        where: { user_id: userId, is_liked: true },
      }),
      Promise.all([
        this.prisma.eatOutLike.count({ where: { user_id: userId, is_liked: true } }),
        this.prisma.cookSelfLike.count({ where: { user_id: userId, is_liked: true } }),
      ]).then(([a, b]) => a + b),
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

    return {
      message: 'Insight AI pola makan',
      data: {
        summary: {
          total_recommend:   totalRecommend,
          total_like:        totalLikeAll,
          total_unique_food: totalUniqueAll,
        },
        week: {
          total_interactions: totalLikeAll,
          subtitle:           `Berdasarkan ${totalRecommend} rekomendasi • 7 hari terakhir`,
          top_foods:          topFoods,
          day_activity:       dayActivityWithPercent,
        },
        flavor_profile: flavorProfile,
        insights:       this.generateInsights(avgScores),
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
        description: 'Kamu berani coba menu baru, terutama kalau bareng teman. NAGIH akan kasih pilihan eksplorasi saat kamu tidak sendirian.',
        color:       'red',
        icon:        '🌶️',
      })
    }
    if (scores.gurih >= 7) {
      insights.push({
        type:        'Comfort Seeker',
        description: 'Makanan nagih kamu adalah bakso dan mie ayam. Makanan berkuah yang hangat. Cocok banget saat kamu lelah atau stress.',
        color:       'yellow',
        icon:        '🌿',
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
        description: 'Kamu punya bakso dan kopi langganan yang nggak bisa digantikan. Ini tanda selera yang tajam. NAGIH akan prioritaskan tempat yang "khas".',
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