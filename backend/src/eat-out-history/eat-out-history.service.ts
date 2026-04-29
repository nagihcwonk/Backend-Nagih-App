import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { RecordHistoryDto, QueryHistoryDto } from './dto/eat-out-history.dto'

@Injectable()
export class EatOutHistoryService {
  constructor(private prisma: PrismaService) {}

  private getDateFilter(period?: string): Date | undefined {
    if (!period) return undefined
    const now = new Date()
    if (period === 'today') {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    }
    if (period === 'week') {
      const day  = now.getDay()
      const diff = now.getDate() - day + (day === 0 ? -6 : 1)
      const d    = new Date(now)
      d.setDate(diff)
      d.setHours(0, 0, 0, 0)
      return d
    }
    if (period === 'month') {
      return new Date(now.getFullYear(), now.getMonth(), 1)
    }
    return undefined
  }

  async record(userId: number, dto: RecordHistoryDto) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: dto.eat_out_uuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    const data = await this.prisma.eatOutHistory.create({
      data: {
        user_id:    userId,
        eat_out_id: eatOut.id,
        action:     dto.action,
        mode:       dto.mode ?? 'eat_out',
      },
      include: {
        eatOut: {
          include: {
            restaurants: { include: { restaurant: true } },
          },
        },
      },
    })

    return { message: 'History berhasil dicatat', data }
  }

  async findAll(userId: number, query: QueryHistoryDto) {
    const { page = 1, limit = 10, action, period, mode } = query
    const skip = (page - 1) * limit

    const where: any = { user_id: userId }
    if (action) where.action = action
    if (mode)   where.mode   = mode

    const dateFrom = this.getDateFilter(period)
    if (dateFrom) where.created_at = { gte: dateFrom }

    const [data, total] = await Promise.all([
      this.prisma.eatOutHistory.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: {
          eatOut: {
            include: {
              restaurants: { include: { restaurant: true } },
            },
          },
        },
      }),
      this.prisma.eatOutHistory.count({ where }),
    ])

    // Group by tanggal untuk tampilan Riwayat
    const grouped = this.groupByDate(data)

    return {
      message: 'Riwayat',
      data:    grouped,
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
      const dateStr      = fmt(new Date(h.created_at))
      const todayStr     = fmt(today)
      const yesterdayStr = fmt(yesterday)

      let label: string
      if (dateStr === todayStr)          label = 'Hari Ini'
      else if (dateStr === yesterdayStr) label = 'Kemarin'
      else {
        label = new Date(h.created_at).toLocaleDateString('id-ID', {
          weekday: 'long',
          day:     'numeric',
          month:   'long',
        })
      }

      if (!groups[label]) groups[label] = []
      groups[label].push(h)
    }

    return Object.entries(groups).map(([label, items]) => ({ label, items }))
  }

  async getStats(userId: number) {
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

    // Stats per mode
    const [eatOutInteractions, tasteProfileInteractions] = await Promise.all([
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, mode: 'eat_out' },
      }),
      this.prisma.eatOutHistory.count({
        where: { user_id: userId, mode: 'taste_profile' },
      }),
    ])

    return {
      message: 'Statistik riwayat',
      data: {
        total_recommend:   totalRecommend,
        total_like:        totalLike,
        total_unique_food: totalUnique,
        by_mode: {
          eat_out:       eatOutInteractions,
          taste_profile: tasteProfileInteractions,
        },
      },
    }
  }
}