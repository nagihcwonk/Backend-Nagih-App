import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ToggleLikeDto } from './dto/eat-out-like.dto'

@Injectable()
export class EatOutLikeService {
  constructor(private prisma: PrismaService) {}

  async toggleLike(userId: number, dto: ToggleLikeDto) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: dto.eat_out_uuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')
  
    // Upsert — kalau belum ada buat baru, kalau sudah ada update
    await this.prisma.eatOutLike.upsert({
      where: {
        user_id_eat_out_id: {
          user_id: userId,
          eat_out_id: eatOut.id,
        },
      },
      update: { is_liked: dto.is_liked },
      create: {
        user_id: userId,
        eat_out_id: eatOut.id,
        is_liked: dto.is_liked,
      },
    })
  
    // Catat ke history
    await this.prisma.eatOutHistory.create({
      data: {
        user_id: userId,
        eat_out_id: eatOut.id,
        action: dto.is_liked ? 'like' : 'unlike',
      },
    })
  
    return {
      message: dto.is_liked ? 'Berhasil like' : 'Berhasil unlike',
      data: {
        eat_out_uuid: dto.eat_out_uuid,
        is_liked: dto.is_liked,
      },
    }
  }

  async getStatus(userId: number, eatOutUuid: string) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: eatOutUuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    const like = await this.prisma.eatOutLike.findUnique({
      where: {
        user_id_eat_out_id: {
          user_id: userId,
          eat_out_id: eatOut.id,
        },
      },
    })

    return {
      message: 'Status like',
      data: {
        eat_out_uuid: eatOutUuid,
        is_liked: like?.is_liked ?? false,
      },
    }
  }

  async getLikedList(userId: number) {
    const likes = await this.prisma.eatOutLike.findMany({
      where: { user_id: userId, is_liked: true },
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
      message: 'Daftar eat out yang disukai',
      data: likes.map(l => l.eatOut),
      meta: { total: likes.length },
    }
  }
}