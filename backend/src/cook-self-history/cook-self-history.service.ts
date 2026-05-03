import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { RecordCookSelfHistoryDto, QueryCookSelfHistoryDto } from './dto/cook-self-history.dto'

@Injectable()
export class CookSelfHistoryService {
  constructor(private prisma: PrismaService) {}

  private getDateFilter(period?: string): Date | undefined {
    if (!period) return undefined
    const now = new Date()
    if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    if (period === 'week') {
      const d = new Date(now)
      d.setDate(now.getDate() - 7)
      d.setHours(0, 0, 0, 0)
      return d
    }
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1)
    return undefined
  }

  async record(userId: number, dto: RecordCookSelfHistoryDto) {
    const { masterRecipeId, userRecipeId } = await this.resolveRecipe(dto.recipe_uuid, userId)

    const data = await this.prisma.cookSelfHistory.create({
      data: {
        user_id:          userId,
        master_recipe_id: masterRecipeId ?? null,
        user_recipe_id:   userRecipeId   ?? null,
        action:           dto.action,
      },
      include: {
        masterRecipe: true,
        userRecipe:   true,
      },
    })

    return { message: 'History berhasil dicatat', data }
  }

  async findAll(userId: number, query: QueryCookSelfHistoryDto) {
    const { page = 1, limit = 10, action, period } = query
    const skip = (page - 1) * limit

    const where: any = { user_id: userId }
    if (action) where.action = action

    const dateFrom = this.getDateFilter(period)
    if (dateFrom) where.created_at = { gte: dateFrom }

    const [data, total] = await Promise.all([
      this.prisma.cookSelfHistory.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: {
          masterRecipe: true,
          userRecipe:   true,
        },
      }),
      this.prisma.cookSelfHistory.count({ where }),
    ])

    return {
      message: 'Riwayat cook self',
      data:    this.groupByDate(data),
      meta:    { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  private groupByDate(histories: any[]) {
    const groups: Record<string, any[]> = {}
    const today     = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    const fmt = (d: Date) => d.toISOString().split('T')[0]

    for (const h of histories) {
      const dateStr = fmt(new Date(h.created_at))
      let label: string

      if (dateStr === fmt(today))          label = 'Hari Ini'
      else if (dateStr === fmt(yesterday)) label = 'Kemarin'
      else {
        label = new Date(h.created_at).toLocaleDateString('id-ID', {
          weekday: 'long', day: 'numeric', month: 'long',
        })
      }

      if (!groups[label]) groups[label] = []
      groups[label].push({
        ...h,
        type:   h.masterRecipe ? 'master' : 'user',
        recipe: h.masterRecipe ?? h.userRecipe,
      })
    }

    return Object.entries(groups).map(([label, items]) => ({ label, items }))
  }

  async getStats(userId: number) {
    const [totalLike, totalCookDone, totalUnique] = await Promise.all([
      this.prisma.cookSelfLike.count({ where: { user_id: userId, is_liked: true } }),
      this.prisma.cookSelfHistory.count({ where: { user_id: userId, action: 'cook_done' } }),
      Promise.all([
        this.prisma.cookSelfHistory
          .groupBy({ by: ['master_recipe_id'], where: { user_id: userId, master_recipe_id: { not: null } } })
          .then(r => r.length),
        this.prisma.cookSelfHistory
          .groupBy({ by: ['user_recipe_id'], where: { user_id: userId, user_recipe_id: { not: null } } })
          .then(r => r.length),
      ]).then(([a, b]) => a + b),
    ])

    return {
      message: 'Statistik cook self',
      data: { total_like: totalLike, total_cook_done: totalCookDone, total_unique_recipe: totalUnique },
    }
  }

  // ==================== HELPER ====================

  private async resolveRecipe(recipeUuid: string, userId: number) {
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })
    if (master) return { masterRecipeId: master.id, userRecipeId: null }

    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (userRecipe) return { masterRecipeId: null, userRecipeId: userRecipe.id }

    throw new NotFoundException('Resep tidak ditemukan')
  }
}