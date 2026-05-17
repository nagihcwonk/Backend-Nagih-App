import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateEatOutDto, UpdateEatOutDto } from './dto/eat-out.dto'
import { QueryEatOutDto } from './dto/query-eat-out.dto'

@Injectable()
export class EatOutService {
  constructor(private prisma: PrismaService) {}

  private includeRestaurants = {
    restaurants: {
      include: { restaurant: true },
    },
  }

  private calculateDistance(lat1: number, long1: number, lat2: number, long2: number): number {
    const R    = 6371
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (long2 - long1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
  }

  private enrichRestaurants(eatOut: any, userLat?: number, userLong?: number) {
    if (!eatOut) return eatOut

    const restaurants = eatOut.restaurants?.map((r: any) => ({
      ...r,
      restaurant: {
        ...r.restaurant,
        distance_km: (userLat && userLong && r.restaurant?.lat && r.restaurant?.long)
          ? this.calculateDistance(userLat, userLong, r.restaurant.lat, r.restaurant.long)
          : null,
      },
    })) ?? []

    const sorted = userLat && userLong
      ? [...restaurants].sort((a: any, b: any) =>
          (a.restaurant?.distance_km ?? 999) - (b.restaurant?.distance_km ?? 999)
        )
      : restaurants

    return { ...eatOut, restaurants: sorted }
  }

  // ==================== ADMIN ====================

  async findAll(query: QueryEatOutDto, userLat?: number, userLong?: number) {
    const {
      page  = 1,
      limit = 10,
      search,
      type_mood,
      category,
      is_halal,
      is_near,
      is_top_rating,
    } = query

    const skip  = (page - 1) * limit
    const where: any = { deleted_at: null }

    if (search) {
      where.OR = [
        { title:          { contains: search } },
        { title_friendly: { contains: search } },
        { category:       { contains: search } },
      ]
    }

    if (type_mood)                   where.type_mood     = type_mood
    if (category && !search)         where.category      = { contains: category }
    if (is_halal !== undefined)      where.is_halal      = is_halal
    if (is_near !== undefined)       where.is_near       = is_near
    if (is_top_rating !== undefined) where.is_top_rating = is_top_rating

    const [data, total] = await Promise.all([
      this.prisma.eatOut.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: this.includeRestaurants,
      }),
      this.prisma.eatOut.count({ where }),
    ])

    const enriched = data.map(eatOut => this.enrichRestaurants(eatOut, userLat, userLong))

    return {
      message: 'Data eat out',
      data:    enriched,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async findOne(uuid: string, userLat?: number, userLong?: number) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where:   { eat_out_uuid: uuid },
      include: this.includeRestaurants,
    })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const enriched = this.enrichRestaurants(eatOut, userLat, userLong)

    return { message: 'Detail eat out', data: enriched }
  }

  async create(dto: CreateEatOutDto, imageUrl?: string) {
    const { restaurantIds, ...eatOutData } = dto

    let restaurantDbIds: bigint[] = []
    if (restaurantIds?.length) {
      const restaurants = await this.prisma.restaurant.findMany({
        where:  { restaurant_uuid: { in: restaurantIds }, deleted_at: null },
        select: { id: true },
      })
      restaurantDbIds = restaurants.map(r => r.id)
    }

    const data = await this.prisma.eatOut.create({
      data: {
        ...eatOutData,
        ...(imageUrl && { image_url: imageUrl }),
        ...(restaurantDbIds.length && {
          restaurants: {
            create: restaurantDbIds.map(id => ({ restaurant_id: id })),
          },
        }),
      },
      include: this.includeRestaurants,
    })

    return { message: 'Eat out berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateEatOutDto, imageUrl?: string) {
    const existing = await this.findOne(uuid)
    const { restaurantIds, ...eatOutData } = dto

    if (restaurantIds !== undefined) {
      await this.prisma.eatOutRestaurant.deleteMany({
        where: { eat_out_id: existing.data.id },
      })
    }

    let restaurantDbIds: bigint[] = []
    if (restaurantIds?.length) {
      const restaurants = await this.prisma.restaurant.findMany({
        where:  { restaurant_uuid: { in: restaurantIds }, deleted_at: null },
        select: { id: true },
      })
      restaurantDbIds = restaurants.map(r => r.id)
    }

    const data = await this.prisma.eatOut.update({
      where: { eat_out_uuid: uuid },
      data: {
        ...eatOutData,
        ...(imageUrl && { image_url: imageUrl }),
        ...(restaurantDbIds.length && {
          restaurants: {
            create: restaurantDbIds.map(id => ({ restaurant_id: id })),
          },
        }),
      },
      include: this.includeRestaurants,
    })

    return { message: 'Eat out berhasil diupdate', data }
  }

  async remove(uuid: string) {
    await this.findOne(uuid)
    await this.prisma.eatOut.update({
      where: { eat_out_uuid: uuid },
      data:  { deleted_at: new Date() },
    })
    return { message: 'Eat out berhasil dihapus', data: null }
  }

  async addRestaurant(eatOutUuid: string, restaurantUuid: string) {
    const eatOut = await this.findOne(eatOutUuid)
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { restaurant_uuid: restaurantUuid },
    })
    if (!restaurant) throw new NotFoundException('Restoran tidak ditemukan')

    const data = await this.prisma.eatOutRestaurant.create({
      data:    { eat_out_id: eatOut.data.id, restaurant_id: restaurant.id },
      include: { restaurant: true },
    })
    return { message: 'Restoran berhasil ditambahkan ke eat out', data }
  }

  async removeRestaurant(eatOutUuid: string, restaurantUuid: string) {
    const eatOut = await this.findOne(eatOutUuid)
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { restaurant_uuid: restaurantUuid },
    })
    if (!restaurant) throw new NotFoundException('Restoran tidak ditemukan')

    await this.prisma.eatOutRestaurant.deleteMany({
      where: { eat_out_id: eatOut.data.id, restaurant_id: restaurant.id },
    })
    return { message: 'Restoran berhasil dihapus dari eat out', data: null }
  }

  // ==================== USER ====================

  async userFindAll(userId: number, query: QueryEatOutDto, userLat?: number, userLong?: number) {
    const {
      page  = 1,
      limit = 10,
      search,
      type_mood,
      category,
      is_halal,
      is_near,
      is_top_rating,
      min_price,
      max_price, 
    } = query

    const skip = (page - 1) * limit

    // Ambil eat_out_id yang sudah di-like/unlike oleh user
    const likedOrUnliked = await this.prisma.eatOutLike.findMany({
      where:  { user_id: userId },
      select: { eat_out_id: true },
    })
    const excludedIds = likedOrUnliked.map((l: any) => l.eat_out_id)

    const where: any = {
      deleted_at: null,
      ...(excludedIds.length > 0 && {
        id: { notIn: excludedIds },
      }),
    }

    if (search) {
      where.OR = [
        { title:          { contains: search } },
        { title_friendly: { contains: search } },
        { category:       { contains: search } },
      ]
    }

    if (type_mood)                   where.type_mood     = type_mood
    if (category && !search)         where.category      = { contains: category }
    if (is_halal !== undefined)      where.is_halal      = is_halal
    if (is_near !== undefined)       where.is_near       = is_near
    if (is_top_rating !== undefined) where.is_top_rating = is_top_rating

    if (min_price !== undefined || max_price !== undefined) {
      where.price = {
        ...(min_price !== undefined && { gte: min_price }),
        ...(max_price !== undefined && { lte: max_price }),
      }
    }

    const [data, total] = await Promise.all([
      this.prisma.eatOut.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: this.includeRestaurants,
      }),
      this.prisma.eatOut.count({ where }),
    ])

    const enriched = data.map(eatOut => this.enrichRestaurants(eatOut, userLat, userLong))

    return {
      message: 'Data eat out',
      data:    enriched,
      meta: {
        total,
        page,
        limit,
        totalPages:   Math.ceil(total / limit),
        has_location: !!(userLat && userLong),
      },
    }
  }

  async userFindOne(userId: number, uuid: string, userLat?: number, userLong?: number) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where:   { eat_out_uuid: uuid, deleted_at: null },
      include: this.includeRestaurants,
    })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const liked = await this.prisma.eatOutLike.findFirst({
      where: { user_id: userId, eat_out_id: eatOut.id },
    })

    const enriched = this.enrichRestaurants(eatOut, userLat, userLong)

    return {
      message: 'Detail eat out',
      data: {
        ...enriched,
        is_liked:     liked ? liked.is_liked : null,
        has_liked:    !!liked,
        has_location: !!(userLat && userLong),
      },
    }
  }

  async toggleLike(userId: number, eatOutUuid: string) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: eatOutUuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const existing = await this.prisma.eatOutLike.findFirst({
      where: { user_id: userId, eat_out_id: eatOut.id },
    })

    if (existing) {
      const updated = await this.prisma.eatOutLike.update({
        where: { id: existing.id },
        data:  { is_liked: !existing.is_liked },
      })

      await this.prisma.eatOutHistory.create({
        data: {
          user_id:    userId,
          eat_out_id: eatOut.id,
          action:     updated.is_liked ? 'like' : 'unlike',
          mode:       'taste_profile',
        },
      })

      return {
        message: updated.is_liked ? 'Eat out berhasil di-like' : 'Eat out berhasil di-unlike',
        data:    { is_liked: updated.is_liked },
      }
    }

    const created = await this.prisma.eatOutLike.create({
      data: {
        user_id:    userId,
        eat_out_id: eatOut.id,
        is_liked:   true,
        mode:       'taste_profile',
      },
    })

    await this.prisma.eatOutHistory.create({
      data: {
        user_id:    userId,
        eat_out_id: eatOut.id,
        action:     'like',
        mode:       'taste_profile',
      },
    })

    return {
      message: 'Eat out berhasil di-like',
      data:    { is_liked: created.is_liked },
    }
  }

  async getLikedEatOuts(userId: number, userLat?: number, userLong?: number) {
    const likes = await this.prisma.eatOutLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: {
        eatOut: {
          include: this.includeRestaurants,
        },
      },
      orderBy: { created_at: 'desc' },
    })

    const data = likes.map((l: any) =>
      this.enrichRestaurants(l.eatOut, userLat, userLong)
    )

    return {
      message: 'Eat out yang disukai',
      data,
      meta: {
        total:        data.length,
        has_location: !!(userLat && userLong),
      },
    }
  }
}