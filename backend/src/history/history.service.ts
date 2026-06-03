import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryUnifiedHistoryDto } from './dto/history.dto'

@Injectable()
export class HistoryService {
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

  private safeParseRecipe(recipes: any): any {
    try {
      let parsed = recipes
      if (typeof parsed === 'string') parsed = JSON.parse(parsed)
      if (typeof parsed === 'string') parsed = JSON.parse(parsed)
      return Array.isArray(parsed) ? parsed[0] : parsed
    } catch {
      return null
    }
  }

  async findAll(userId: number, query: QueryUnifiedHistoryDto) {
    const { page = 1, limit = 10, period, type = 'all', lat, long } = query
    const skip        = (page - 1) * limit
    const dateFrom    = this.getDateFilter(period)
    const dateWhere   = dateFrom ? { gte: dateFrom } : undefined
    const hasLocation = !!(lat && long)

    // ==================== EAT OUT LIKES ====================
    let eatOutItems: any[] = []
    if (type === 'all' || type === 'eat_out') {
      const eatOutLikes = await this.prisma.eatOutLike.findMany({
        where: {
          user_id:  userId,
          is_liked: true,
          ...(dateWhere ? { updated_at: dateWhere } : {}),
        },
        orderBy: { updated_at: 'desc' },
        include: {
          eatOut: {
            select: {
              eat_out_uuid:   true,
              title:          true,
              title_friendly: true,
              price:          true,
              rating:         true,
              category:       true,
              type_mood:      true,
              image_url:      true,
            }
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
        }
      })

      // Ambil restaurant via eat_out_id kalau eatOutRestaurant null
      const eatOutIds = eatOutLikes
        .filter(l => !l.eatOutRestaurant)
        .map(l => l.eat_out_id)

      const fallbackRestaurants = eatOutIds.length > 0
        ? await this.prisma.eatOutRestaurant.findMany({
            where: { eat_out_id: { in: eatOutIds } },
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
                }
              }
            },
            distinct: ['eat_out_id'],
          })
        : []

      const fallbackMap = new Map(fallbackRestaurants.map(r => [r.eat_out_id.toString(), r]))

      eatOutItems = eatOutLikes.map(l => {
        const relRestaurant = l.eatOutRestaurant
          ?? fallbackMap.get(l.eat_out_id.toString())
          ?? null

        const restaurant  = relRestaurant?.restaurant ?? null
        const distance_km = (hasLocation && restaurant?.lat && restaurant?.long)
          ? this.calculateDistance(lat!, long!, restaurant.lat, restaurant.long)
          : null

        return {
          history_type:            'eat_out',
          action:                  'like',
          mode:                    l.mode,
          created_at:              l.updated_at,
          eat_out:                 l.eatOut,
          eat_out_restaurant_uuid: relRestaurant?.eat_out_restaurant_uuid ?? null,
          restaurant:              restaurant ? { ...restaurant, distance_km } : null,
        }
      })
    }

    // ==================== RECIPE LIKES ====================
    let recipeItems: any[] = []
    if (type === 'all' || type === 'recipe') {
      const recipeLikes = await this.prisma.cookSelfLike.findMany({
        where: {
          user_id:  userId,
          is_liked: true,
          ...(dateWhere ? { updated_at: dateWhere } : {}),
        },
        orderBy: { updated_at: 'desc' },
        include: {
          masterRecipe: {
            select: {
              recipe_uuid: true,
              title:       true,
              image_url:   true,
              category:    true,
              description: true,
              rating:      true,
              meta:        true,
              source:      true,
              created_at:  true,
            }
          },
          userRecipe: {
            select: {
              id:              true,
              recipe_uuid:     true,
              user_id:         true,
              session_id:      true,
              request_message: true,
              recipes:         true,
              created_at:      true,
            }
          }
        }
      })

      recipeItems = recipeLikes.map(l => {
        if (l.masterRecipe) {
          return {
            history_type: 'recipe',
            action:       'like',
            created_at:   l.updated_at,
            recipe_type:  'master',
            recipe: {
              recipe_uuid: l.masterRecipe.recipe_uuid,
              title:       l.masterRecipe.title,
              description: l.masterRecipe.description ?? null,
              image_url:   l.masterRecipe.image_url   ?? null,
              image_type:  l.masterRecipe.image_url   ? 'system' : 'ai',
              category:    l.masterRecipe.category    ?? null,
              rating:      l.masterRecipe.rating      ?? null,
              meta:        l.masterRecipe.meta        ?? null,
            },
          }
        }

        // User recipe — flatten dari field recipes
        const parsed = this.safeParseRecipe(l.userRecipe?.recipes)
        return {
          history_type: 'recipe',
          action:       'like',
          created_at:   l.updated_at,
          recipe_type:  'user',
          recipe: {
            recipe_uuid: l.userRecipe?.recipe_uuid       ?? null,
            title:       parsed?.title                   ?? null,
            description: parsed?.description             ?? null,
            image_url:   parsed?.image?.thumbnail        ?? parsed?.image_url ?? null,
            image_type:  parsed?.image?.thumbnail        ? 'system' : 'ai',
            category:    parsed?.category                ?? null,
            rating:      parsed?.rating                  ?? null,
            meta:        parsed?.meta                    ?? null,
          },
        }
      })
    }

    // ==================== MERGE + SORT DESC + PAGINATE ====================
    const merged    = [...eatOutItems, ...recipeItems]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    const total     = merged.length
    const paginated = merged.slice(skip, skip + limit)

    // ==================== SUMMARY ====================
    const [totalEatOut, totalRecipe] = await Promise.all([
      this.prisma.eatOutLike.count({ where: { user_id: userId, is_liked: true } }),
      this.prisma.cookSelfLike.count({ where: { user_id: userId, is_liked: true } }),
    ])

    return {
      message: 'Riwayat',
      data:    paginated,
      meta: {
        total,
        page,
        limit,
        totalPages:   Math.ceil(total / limit),
        has_location: hasLocation,
      },
      summary: {
        total_eat_out: totalEatOut,
        total_recipe:  totalRecipe,
        total:         totalEatOut + totalRecipe,
      }
    }
  }
}