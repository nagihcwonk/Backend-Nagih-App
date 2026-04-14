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
      const day = now.getDay()
      const diff = now.getDate() - day + (day === 0 ? -6 : 1)
      return new Date(now.setDate(diff))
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
        user_id: userId,
        eat_out_id: eatOut.id,
        action: dto.action,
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
    const { page = 1, limit = 10, action, period } = query
    const skip = (page - 1) * limit

    const where: any = { user_id: userId }
    if (action) where.action = action

    const dateFrom = this.getDateFilter(period)
    if (dateFrom) where.created_at = { gte: dateFrom }

    const [data, total] = await Promise.all([
      this.prisma.eatOutHistory.findMany({
        where,
        skip,
        take: limit,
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

    return {
      message: 'Riwayat eat out',
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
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
        .groupBy({
          by: ['eat_out_id'],
          where: { user_id: userId },
        })
        .then(r => r.length),
    ])

    return {
      message: 'Statistik riwayat',
      data: {
        total_recommend: totalRecommend,
        total_like: totalLike,
        total_unique_food: totalUnique,
      },
    }
  }
}