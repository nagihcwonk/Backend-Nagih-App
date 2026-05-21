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

    // Resolve eat_out_restaurant_id dari uuid kalau ada
    let eatOutRestaurantId: bigint | undefined
    if (dto.eat_out_restaurant_uuid) {
      const eatOutRestaurant = await this.prisma.eatOutRestaurant.findUnique({
        where: { eat_out_restaurant_uuid: dto.eat_out_restaurant_uuid },
      })
      if (!eatOutRestaurant) throw new NotFoundException('Restaurant tidak ditemukan')
      eatOutRestaurantId = eatOutRestaurant.id
    }

    await this.prisma.eatOutLike.upsert({
      where: {
        user_id_eat_out_id_mode: {
          user_id:    userId,
          eat_out_id: eatOut.id,
          mode,
        },
      },
      update: {
        is_liked:              dto.is_liked,
        eat_out_restaurant_id: eatOutRestaurantId ?? null,
      },
      create: {
        user_id:               userId,
        eat_out_id:            eatOut.id,
        eat_out_restaurant_id: eatOutRestaurantId ?? null,
        is_liked:              dto.is_liked,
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
        eat_out_uuid:           dto.eat_out_uuid,
        eat_out_restaurant_uuid: dto.eat_out_restaurant_uuid ?? null,
        is_liked:               dto.is_liked,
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
        eat_out_uuid:    eatOutUuid,
        is_liked:        like?.is_liked ?? false,
        mode,
        restaurant:      like?.eatOutRestaurant?.restaurant ?? null,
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
            restaurants: {
              include: { restaurant: true }
            },
          },
        },
        eatOutRestaurant: {
          select: {
            eat_out_restaurant_uuid: true,
            restaurant: {
              select: {
                restaurant_uuid: true,
                name:            true,
                address:         true,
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
      data: likes.map(l => ({
        ...l.eatOut,
        mode:                    l.mode,
        selected_restaurant:     l.eatOutRestaurant?.restaurant ?? null, // restaurant yang dipilih saat like
        eat_out_restaurant_uuid: l.eatOutRestaurant?.eat_out_restaurant_uuid ?? null,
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