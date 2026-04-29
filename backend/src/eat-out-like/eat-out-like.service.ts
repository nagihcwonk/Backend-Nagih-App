import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ToggleLikeDto } from './dto/eat-out-like.dto'

@Injectable()
export class EatOutLikeService {
  constructor(private prisma: PrismaService) {}

  async toggleLike(userId: number, dto: ToggleLikeDto) {
    const mode = dto.mode ?? 'eat_out'

    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: dto.eat_out_uuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    // Upsert by user_id + eat_out_id + mode (tidak double antar mode)
    await this.prisma.eatOutLike.upsert({
      where: {
        user_id_eat_out_id_mode: {
          user_id:    userId,
          eat_out_id: eatOut.id,
          mode,
        },
      },
      update: { is_liked: dto.is_liked },
      create: {
        user_id:    userId,
        eat_out_id: eatOut.id,
        is_liked:   dto.is_liked,
        mode,
      },
    })

    // Catat ke history
    await this.prisma.eatOutHistory.create({
      data: {
        user_id:    userId,
        eat_out_id: eatOut.id,
        action:     dto.is_liked ? 'like' : 'unlike',
        mode,
      },
    })

    return {
      message: dto.is_liked ? 'Berhasil like' : 'Berhasil unlike',
      data: {
        eat_out_uuid: dto.eat_out_uuid,
        is_liked:     dto.is_liked,
        mode,
      },
    }
  }

  async getStatus(userId: number, eatOutUuid: string, mode: string = 'eat_out') {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: eatOutUuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    const like = await this.prisma.eatOutLike.findUnique({
      where: {
        user_id_eat_out_id_mode: {
          user_id:    userId,
          eat_out_id: eatOut.id,
          mode,
        },
      },
    })

    return {
      message: 'Status like',
      data: {
        eat_out_uuid: eatOutUuid,
        is_liked:     like?.is_liked ?? false,
        mode,
      },
    }
  }

  async getLikedList(userId: number, mode?: string) {
    const where: any = { user_id: userId, is_liked: true }
    if (mode && mode !== 'semua') where.mode = mode

    const likes = await this.prisma.eatOutLike.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        eatOut: {
          include: {
            restaurants: { include: { restaurant: true } },
          },
        },
      },
    })

    return {
      message: 'Daftar yang disukai',
      data:    likes.map(l => ({ ...l.eatOut, mode: l.mode })),
      meta:    { total: likes.length },
    }
  }

  async getMyLikesGrouped(userId: number) {
    const [eatOutLikes, tasteProfileLikes] = await Promise.all([
      this.prisma.eatOutLike.count({
        where: { user_id: userId, is_liked: true, mode: 'eat_out' },
      }),
      this.prisma.eatOutLike.count({
        where: { user_id: userId, is_liked: true, mode: 'taste_profile' },
      }),
    ])

    return {
      message: 'Summary likes per mode',
      data: {
        eat_out:       eatOutLikes,
        taste_profile: tasteProfileLikes,
        total:         eatOutLikes + tasteProfileLikes,
      },
    }
  }
}