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
      include: {
        eatOutRestaurant: {
          select: {
            eat_out_restaurant_uuid: true,
            restaurant: {
              select: {
                restaurant_uuid: true,
                name:            true,
                image_url:       true,
              }
            }
          }
        }
      }
    })

    return {
      message: 'Status like',
      data: {
        eat_out_uuid: eatOutUuid,
        is_liked:     like?.is_liked ?? false,
        mode,
        restaurant:   like?.eatOutRestaurant?.restaurant ?? null,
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
        eatOut: true,
        eatOutRestaurant: {
          include: {
            restaurant: {
              select: {
                restaurant_uuid: true,
                name:            true,
                address:         true,
                open_hours:      true,
                lat:             true,
                long:            true,
                google_maps_url: true,
                rating:          true,
                image_url:       true,
              }
            }
          }
        }
      },
    })

    return {
      message: 'Daftar yang disukai',
      data: likes.map((l: any) => ({
        // Data eat out
        id:                    l.eatOut.id,
        eat_out_uuid:          l.eatOut.eat_out_uuid,
        title:                 l.eatOut.title,
        title_friendly:        l.eatOut.title_friendly,
        description:           l.eatOut.description ?? null,
        category:              l.eatOut.category,
        type_mood:             l.eatOut.type_mood,
        price:                 l.eatOut.price,
        rating:                l.eatOut.rating,
        image_url:             l.eatOut.image_url,
        is_halal:              l.eatOut.is_halal,
        is_near:               l.eatOut.is_near,
        is_top_rating:         l.eatOut.is_top_rating,
        score_pedas:           l.eatOut.score_pedas,
        score_gurih:           l.eatOut.score_gurih,
        score_berkuah:         l.eatOut.score_berkuah,
        score_manis:           l.eatOut.score_manis,
        score_toleransi_aroma: l.eatOut.score_toleransi_aroma,
        created_at:            l.eatOut.created_at,
        updated_at:            l.eatOut.updated_at,
        // Restaurant yang dipilih saat like
        restaurants:           l.eatOutRestaurant?.restaurant ?? null,
        // Meta like
        mode:                  l.mode,
        liked_at:              l.created_at,
      })),
      meta: { total: likes.length },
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