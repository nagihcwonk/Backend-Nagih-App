import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateEatOutDto, UpdateEatOutDto } from './dto/eat-out.dto'
import { QueryEatOutDto, QueryEatOutUserDto } from './dto/query-eat-out.dto'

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

  private formatEatOut(eatOut: any, userLat?: number, userLong?: number) {
    if (!eatOut) return eatOut

    let distance_km: number | null = null
    if (userLat && userLong && eatOut.restaurants?.length > 0) {
      const distances = eatOut.restaurants
        .map((r: any) => r.restaurant)
        .filter((r: any) => r?.lat && r?.long)
        .map((r: any) => this.calculateDistance(userLat, userLong, r.lat, r.long))
        .sort((a: number, b: number) => a - b)
      if (distances.length > 0) distance_km = distances[0]
    }

    const { restaurants: _, ...rest } = eatOut
    return { ...rest, distance_km }
  }

  /**
   * Ambil restaurant yang namanya paling cocok dengan title eat out,
   * sort by distance, return 1 terdekat
   */
  private async getNearestRestaurant(eatOutId: bigint, title: string, userLat?: number, userLong?: number) {
    const eatOutRestaurants = await this.prisma.eatOutRestaurant.findMany({
      where:   { eat_out_id: eatOutId },
      include: { restaurant: true },
    })

    if (eatOutRestaurants.length === 0) return null

    const titleWords = title.toLowerCase().split(' ').filter((w: string) => w.length > 2)

    const titleFull = title.toLowerCase()

    const scored = eatOutRestaurants
      .map((r: any) => r.restaurant)
      .filter(Boolean)
      .map((r: any) => {
        const rName = r.name.toLowerCase()

        // Hitung berapa kata title yang match
        const matchedWords  = titleWords.filter((w: string) => rName.includes(w))
        const missedWords   = titleWords.filter((w: string) => !rName.includes(w))
        const matchRatio    = titleWords.length > 0 ? matchedWords.length / titleWords.length : 0

        // Base score dari ratio kata yang match (0-100)
        let score = matchRatio * 100

        // Bonus kalau nama mengandung full title
        if (rName.includes(titleFull)) score += 50

        // Bonus bigram — kata berurutan yang match
        for (let i = 0; i < titleWords.length - 1; i++) {
          const bigram = `${titleWords[i]} ${titleWords[i + 1]}`
          if (rName.includes(bigram)) score += 10
        }

        // Penalti per kata yang tidak match
        score -= missedWords.length * 15

        return {
          ...r,
          _score: score,
          distance_km: (userLat && userLong && r.lat && r.long)
            ? this.calculateDistance(userLat, userLong, r.lat, r.long)
            : null,
        }
      })

    const maxScore = Math.max(...scored.map((r: any) => r._score))

    // Ambil yang score tertinggi, lalu sort by distance
    const best = scored
      .filter((r: any) => r._score === maxScore)
      .sort((a: any, b: any) => (a.distance_km ?? 999) - (b.distance_km ?? 999))[0]

    // Hapus field _score sebelum return
    if (best) {
      const { _score, ...rest } = best
      return rest
    }

    return null
  }

  private buildEatOutResponse(eatOut: any, restaurants: any) {
    return {
      id:                    eatOut.id,
      eat_out_uuid:          eatOut.eat_out_uuid,
      title:                 eatOut.title,
      title_friendly:        eatOut.title_friendly,
      description:           eatOut.description ?? null,
      category:              eatOut.category,
      type_mood:             eatOut.type_mood,
      price:                 eatOut.price,
      rating:                eatOut.rating,
      image_url:             eatOut.image_url,
      is_halal:              eatOut.is_halal,
      is_near:               eatOut.is_near,
      is_top_rating:         eatOut.is_top_rating,
      score_pedas:           eatOut.score_pedas,
      score_gurih:           eatOut.score_gurih,
      score_berkuah:         eatOut.score_berkuah,
      score_manis:           eatOut.score_manis,
      score_toleransi_aroma: eatOut.score_toleransi_aroma,
      created_at:            eatOut.created_at,
      updated_at:            eatOut.updated_at,
      restaurants,
    }
  }

  // ==================== ADMIN ====================

  async findAll(query: QueryEatOutDto, userLat?: number, userLong?: number) {
    const { page = 1, limit = 10, search, type_mood, category, is_halal, is_near, is_top_rating } = query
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
      this.prisma.eatOut.findMany({ where, skip, take: limit, orderBy: { created_at: 'desc' }, include: this.includeRestaurants }),
      this.prisma.eatOut.count({ where }),
    ])

    const enriched = data.map(eatOut => this.enrichRestaurants(eatOut, userLat, userLong))

    return {
      message: 'Data eat out',
      data:    enriched,
      meta:    { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async findOne(uuid: string, userLat?: number, userLong?: number, userId?: number) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: uuid },
    })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const [nearest, bookmark] = await Promise.all([
      this.getNearestRestaurant(eatOut.id, eatOut.title, userLat, userLong),
      userId ? this.prisma.eatOutRestaurant.findMany({
        where:  { eat_out_id: eatOut.id },
        select: { id: true },
      }).then(async (rels) => {
        if (!rels.length) return null
        const relIds = rels.map(r => r.id)
        return this.prisma.bookmark.findFirst({
          where: { user_id: userId, type: 'eat_out_restaurant', eat_out_restaurant_id: { in: relIds } },
        })
      }) : null,
    ])

    return {
      message: 'Detail eat out',
      data: {
        ...this.buildEatOutResponse(eatOut, nearest),
        is_bookmarked:  !!bookmark,
        bookmark_uuid:  bookmark?.bookmark_uuid ?? null,
      },
    }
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
          restaurants: { create: restaurantDbIds.map(id => ({ restaurant_id: id })) },
        }),
      },
      include: this.includeRestaurants,
    })

    return { message: 'Eat out berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateEatOutDto, imageUrl?: string) {
    const eatOut = await this.prisma.eatOut.findUnique({ where: { eat_out_uuid: uuid } })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const { restaurantIds, ...eatOutData } = dto

    if (restaurantIds !== undefined) {
      await this.prisma.eatOutRestaurant.deleteMany({ where: { eat_out_id: eatOut.id } })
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
          restaurants: { create: restaurantDbIds.map(id => ({ restaurant_id: id })) },
        }),
      },
      include: this.includeRestaurants,
    })

    return { message: 'Eat out berhasil diupdate', data }
  }

  async remove(uuid: string) {
    const eatOut = await this.prisma.eatOut.findUnique({ where: { eat_out_uuid: uuid } })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    await this.prisma.eatOut.update({
      where: { eat_out_uuid: uuid },
      data:  { deleted_at: new Date() },
    })
    return { message: 'Eat out berhasil dihapus', data: null }
  }

  async addRestaurant(eatOutUuid: string, restaurantUuid: string) {
    const eatOut = await this.prisma.eatOut.findUnique({ where: { eat_out_uuid: eatOutUuid } })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const restaurant = await this.prisma.restaurant.findUnique({ where: { restaurant_uuid: restaurantUuid } })
    if (!restaurant) throw new NotFoundException('Restoran tidak ditemukan')

    const data = await this.prisma.eatOutRestaurant.create({
      data:    { eat_out_id: eatOut.id, restaurant_id: restaurant.id },
      include: { restaurant: true },
    })
    return { message: 'Restoran berhasil ditambahkan ke eat out', data }
  }

  async removeRestaurant(eatOutUuid: string, restaurantUuid: string) {
    const eatOut = await this.prisma.eatOut.findUnique({ where: { eat_out_uuid: eatOutUuid } })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const restaurant = await this.prisma.restaurant.findUnique({ where: { restaurant_uuid: restaurantUuid } })
    if (!restaurant) throw new NotFoundException('Restoran tidak ditemukan')

    await this.prisma.eatOutRestaurant.deleteMany({
      where: { eat_out_id: eatOut.id, restaurant_id: restaurant.id },
    })
    return { message: 'Restoran berhasil dihapus dari eat out', data: null }
  }

  // ==================== USER ====================

  async userFindAll(userId: number, query: QueryEatOutUserDto, userLat?: number, userLong?: number) {
    const { search, type_mood, category, is_halal, is_near, is_top_rating, min_price, max_price } = query

    const likedOrUnliked = await this.prisma.eatOutLike.findMany({
      where:  { user_id: userId },
      select: { eat_out_id: true },
    })
    const excludedIds = likedOrUnliked.map((l: any) => l.eat_out_id)

    const where: any = {
      deleted_at: null,
      ...(excludedIds.length > 0 && { id: { notIn: excludedIds } }),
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

    const all = await this.prisma.eatOut.findMany({ where, include: this.includeRestaurants })

    const pool = [...all]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }

    const formatted = pool
      .slice(0, 10)
      .map(eatOut => this.formatEatOut(eatOut, userLat, userLong))

    return {
      message: 'Data eat out',
      data:    formatted,
      meta:    { total: all.length, has_location: !!(userLat && userLong) },
    }
  }

  async userFindOne(userId: number, uuid: string, userLat?: number, userLong?: number) {
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: uuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Data eat out tidak ditemukan')

    const [liked, nearest] = await Promise.all([
      this.prisma.eatOutLike.findFirst({ where: { user_id: userId, eat_out_id: eatOut.id } }),
      this.getNearestRestaurant(eatOut.id, eatOut.title, userLat, userLong),
    ])

    const eatOutRels = await this.prisma.eatOutRestaurant.findMany({
      where:  { eat_out_id: eatOut.id },
      select: { id: true },
    })
    const relIds  = eatOutRels.map(r => r.id)
    const bookmark = relIds.length ? await this.prisma.bookmark.findFirst({
      where: { user_id: userId, type: 'eat_out_restaurant', eat_out_restaurant_id: { in: relIds } },
    }) : null

    return {
      message: 'Detail eat out',
      data: {
        ...this.buildEatOutResponse(eatOut, nearest),
        is_liked:     liked ? liked.is_liked : null,
        has_liked:    !!liked,
        has_location: !!(userLat && userLong),
        is_bookmarked:  !!bookmark,
        bookmark_uuid:  bookmark?.bookmark_uuid ?? null,
      },
    }
  }

  async getLikedEatOuts(userId: number, userLat?: number, userLong?: number) {
    const likes = await this.prisma.eatOutLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: { eatOut: { include: this.includeRestaurants } },
      orderBy: { created_at: 'desc' },
    })

    const data = likes.map((l: any) => this.enrichRestaurants(l.eatOut, userLat, userLong))

    return {
      message: 'Eat out yang disukai',
      data,
      meta:    { total: data.length, has_location: !!(userLat && userLong) },
    }
  }
}