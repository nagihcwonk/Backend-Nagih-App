import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryExploreDto } from './dto/explore.dto'

@Injectable()
export class ExploreService {
  constructor(private prisma: PrismaService) {}

  // ==================== MAIN EXPLORE ====================

  async explore(userId: number, query: QueryExploreDto) {
    const {
      lat, long,
      search,
      mood,
      price_min, price_max,
      nearest,
      halal,
      top_rating,
      recipe_limit  = 5,
      eat_out_limit = 5,
    } = query

    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    const [recipes, eatOuts] = await Promise.all([
      this.getRecipeRecommendations(userId, tastePalette, { search, recipe_limit }),
      this.getEatOutRecommendations(userId, tastePalette, {
        lat, long, search, mood,
        price_min, price_max,
        nearest, halal, top_rating,
        eat_out_limit,
      }),
    ])

    return {
      message: 'Jelajahi',
      data: {
        rekomendasi_masakan:  recipes,
        rekomendasi_restoran: eatOuts,
      },
      filters_applied: {
        search:     search     ?? null,
        mood:       mood       ?? null,
        price_min:  price_min  ?? null,
        price_max:  price_max  ?? null,
        nearest:    nearest    ?? false,
        halal:      halal      ?? false,
        top_rating: top_rating ?? false,
      },
    }
  }

  // ==================== RECIPE RECOMMENDATIONS ====================

  private async getRecipeRecommendations(
    userId: number,
    tastePalette: any,
    opts: { search?: string; recipe_limit: number },
  ) {
    const { search, recipe_limit } = opts

    // Ambil master recipes
    const masters = await this.prisma.masterCookSelfRecipe.findMany({
      where: {
        deleted_at: null,
        ...(search ? { title: { contains: search } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: recipe_limit * 3, // ambil lebih banyak untuk di-sort by score
    })

    // Score & sort by taste match
    const scored = masters
      .map(m => ({
        recipe_uuid:     m.recipe_uuid,
        type:            'master',
        cook_percentage: tastePalette
          ? this.calcEatMatchScore({
              pedas:                m.flavour ? (m.flavour as any).pedas                ?? 0 : 0,
              gurih:                m.flavour ? (m.flavour as any).gurih                ?? 0 : 0,
              berkuah:              m.flavour ? (m.flavour as any).berkuah              ?? 0 : 0,
              manis:                m.flavour ? (m.flavour as any).manis                ?? 0 : 0,
              toleransi_aroma_kuat: m.flavour ? (m.flavour as any).toleransi_aroma_kuat ?? 0 : 0,
            }, tastePalette)
          : 80,
        recipe: m,
      }))
      .sort((a, b) => b.cook_percentage - a.cook_percentage)
      .slice(0, recipe_limit)

    return scored
  }

  // ==================== EAT OUT RECOMMENDATIONS ====================

  private async getEatOutRecommendations(
    userId: number,
    tastePalette: any,
    opts: {
      lat: number; long: number
      search?:     string
      mood?:       string
      price_min?:  number
      price_max?:  number
      nearest?:    boolean
      halal?:      boolean
      top_rating?: boolean
      eat_out_limit: number
    },
  ) {
    const { lat, long, search, mood, price_min, price_max, nearest, halal, top_rating, eat_out_limit } = opts

    // Build where clause
    const where: any = {
      deleted_at: null,
      restaurants: { some: { deleted_at: null } },
    }

    if (search)     where.OR = [
      { title:          { contains: search } },
      { title_friendly: { contains: search } },
      { category:       { contains: search } },
    ]
    if (mood)       where.type_mood  = mood
    if (halal)      where.is_halal   = true
    if (top_rating) where.is_top_rating = true
    if (nearest)    where.is_near    = true
    if (price_min !== undefined) where.price = { ...where.price, gte: price_min }
    if (price_max !== undefined) where.price = { ...where.price, lte: price_max }

    const eatOuts = await this.prisma.eatOut.findMany({
      where,
      include: {
        restaurants: {
          where:   { deleted_at: null },
          include: {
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
              },
            },
          },
          take: 1, // ambil 1 restaurant terdekat per eat_out
        },
      },
      take: eat_out_limit * 3, // ambil lebih untuk di-sort
    })

    // Score, hitung distance, sort
    const scored = eatOuts
      .map(e => {
        const restaurant     = e.restaurants[0]?.restaurant ?? null
        const distance_km    = (restaurant?.lat && restaurant?.long)
          ? this.calculateDistance(lat, long, restaurant.lat, restaurant.long)
          : null
        const match_score    = tastePalette
          ? this.calcEatMatchScore({
              pedas:                e.score_pedas,
              gurih:                e.score_gurih,
              berkuah:              e.score_berkuah,
              manis:                e.score_manis,
              toleransi_aroma_kuat: e.score_toleransi_aroma,
            }, tastePalette)
          : 80

        return {
          eat_out_uuid:        e.eat_out_uuid,
          title:               e.title,
          title_friendly:      e.title_friendly,
          category:            e.category,
          type_mood:           e.type_mood,
          price:               e.price,
          rating:              e.rating,
          image_url:           e.image_url,
          is_halal:            e.is_halal,
          is_top_rating:       e.is_top_rating,
          match_score,
          eat_out_restaurant_uuid: e.restaurants[0]?.eat_out_restaurant_uuid ?? null,
          restaurant:          restaurant ? { ...restaurant, distance_km } : null,
        }
      })
      .sort((a, b) => {
        // Kalau filter nearest aktif, sort by distance dulu
        if (nearest && a.restaurant?.distance_km != null && b.restaurant?.distance_km != null) {
          return a.restaurant.distance_km - b.restaurant.distance_km
        }
        // Default sort by match_score
        return b.match_score - a.match_score
      })
      .slice(0, eat_out_limit)

    return scored
  }

  // ==================== HELPERS ====================

  private calcEatMatchScore(
    scores: {
      pedas: number; gurih: number; berkuah: number
      manis: number; toleransi_aroma_kuat: number
    },
    tastePalette: any,
  ): number {
    const dims = [
      { val: tastePalette.spicy,                 rec: scores.pedas,                weight: 0.25 },
      { val: tastePalette.savory,                rec: scores.gurih,                weight: 0.25 },
      { val: tastePalette.bear_fruit,            rec: scores.berkuah,              weight: 0.20 },
      { val: tastePalette.sweet,                 rec: scores.manis,                weight: 0.15 },
      { val: tastePalette.strong_odor_tolerance, rec: scores.toleransi_aroma_kuat, weight: 0.15 },
    ]

    let score = 0
    for (const dim of dims) {
      score += Math.max(0, (1 - Math.abs(dim.val - dim.rec) / 10)) * 100 * dim.weight
    }
    return Math.round(score)
  }

  private calculateDistance(lat1: number, long1: number, lat2: number, long2: number): number {
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (long2 - long1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
  }
}