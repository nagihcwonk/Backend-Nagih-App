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

  private groupByDate(items: any[]) {
    const groups: Record<string, any[]> = {}
    const today     = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const fmt = (d: Date) => d.toISOString().split('T')[0]

    for (const item of items) {
      const dateStr = fmt(new Date(item.created_at))
      let label: string

      if (dateStr === fmt(today))          label = 'Hari Ini'
      else if (dateStr === fmt(yesterday)) label = 'Kemarin'
      else {
        label = new Date(item.created_at).toLocaleDateString('id-ID', {
          weekday: 'long', day: 'numeric', month: 'long',
        })
      }

      if (!groups[label]) groups[label] = []
      groups[label].push(item)
    }

    return Object.entries(groups).map(([label, items]) => ({ label, items }))
  }

  async findAll(userId: number, query: QueryUnifiedHistoryDto) {
    const { page = 1, limit = 10, period, type = 'all', lat, long } = query
    const skip      = (page - 1) * limit
    const dateFrom  = this.getDateFilter(period)
    const dateWhere = dateFrom ? { gte: dateFrom } : undefined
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

      eatOutItems = eatOutLikes.map(l => {
        const restaurant = l.eatOutRestaurant?.restaurant ?? null

        const distance_km = (hasLocation && restaurant?.lat && restaurant?.long)
          ? this.calculateDistance(lat!, long!, restaurant.lat, restaurant.long)
          : null

        return {
          history_type:            'eat_out',
          action:                  'like',
          mode:                    l.mode,
          created_at:              l.updated_at,
          eat_out:                 l.eatOut,
          eat_out_restaurant_uuid: l.eatOutRestaurant?.eat_out_restaurant_uuid ?? null,
          selected_restaurant:     restaurant ? { ...restaurant, distance_km } : null,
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
              ingredients: true,
              steps:       true,
              flavour:     true,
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

      recipeItems = recipeLikes.map(l => ({
        history_type: 'recipe',
        action:       'like',
        created_at:   l.updated_at,
        recipe_type:  l.masterRecipe ? 'master' : 'user',
        recipe:       l.masterRecipe ?? l.userRecipe,
      }))
    }

    // ==================== MERGE + SORT + PAGINATE ====================
    const merged   = [...eatOutItems, ...recipeItems]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

    const total     = merged.length
    const paginated = merged.slice(skip, skip + limit)
    const grouped   = this.groupByDate(paginated)

    // ==================== SUMMARY ====================
    const [totalEatOut, totalRecipe] = await Promise.all([
      this.prisma.eatOutLike.count({ where: { user_id: userId, is_liked: true } }),
      this.prisma.cookSelfLike.count({ where: { user_id: userId, is_liked: true } }),
    ])

    return {
      message: 'Riwayat',
      data:    grouped,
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