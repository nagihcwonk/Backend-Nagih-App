import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateBookmarkDto, QueryBookmarkDto } from './dto/bookmark.dto'

@Injectable()
export class BookmarkService {
  constructor(private prisma: PrismaService) {}

  private safeJsonParse(value: any, fallback: any = null): any {
    if (!value) return fallback
    if (typeof value !== 'string') return value

    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }

  private isIngredientCompleted(ingredients: any[]): boolean {
    if (!Array.isArray(ingredients) || ingredients.length === 0) return false
    return ingredients.every((ingredient: any) => ingredient?.checked === true)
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

  async findAll(userId: bigint, query: QueryBookmarkDto) {
    try {
      const page  = Number(query.page)  || 1
      const limit = Number((query as any).limit) || 10
      const { type, source = 'all', lat, long } = query as any
      const skip        = (page - 1) * limit
      const hasLocation = !!(lat && long)

      const where: any = { user_id: userId }

      if (source === 'ai') {
        where.type = 'recipe'
      } else if (source === 'rekomendasi') {
        where.type = 'eat_out_restaurant'
      } else if (type) {
        where.type = type
      }

      const [bookmarks, total, totalEatOutRestaurant, totalRecipe] = await Promise.all([
        this.prisma.bookmark.findMany({
          where,
          include: {
            eatOutRestaurant: {
              include: {
                eatOut: {
                  select: {
                    eat_out_uuid:   true,
                    title:          true,
                    title_friendly: true,
                    description:    true,
                    price:          true,
                    rating:         true,
                    category:       true,
                    type_mood:      true,
                    image_url:      true,
                  }
                },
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
                },
              }
            },
          },
          orderBy: { created_at: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.bookmark.count({ where }),
        this.prisma.bookmark.count({ where: { user_id: userId, type: 'eat_out_restaurant' } }),
        this.prisma.bookmark.count({ where: { user_id: userId, type: 'recipe' } }),
      ])

      const data = await Promise.all(
        bookmarks.map(async (bookmark) => {
          if (bookmark.type === 'eat_out_restaurant') {
            const restaurant  = bookmark.eatOutRestaurant?.restaurant ?? null
            const distance_km = (hasLocation && restaurant?.lat && restaurant?.long)
              ? this.calculateDistance(Number(lat), Number(long), restaurant.lat, restaurant.long)
              : null

            return {
              bookmark_uuid: bookmark.bookmark_uuid,
              type:          bookmark.type,
              created_at:    bookmark.created_at,
              eat_out:       bookmark.eatOutRestaurant?.eatOut ?? null,
              restaurant:    restaurant ? { ...restaurant, distance_km } : null,
            }
          }

          if (bookmark.type === 'recipe' && bookmark.reference_id) {
            let reference: any = null
            let isIngredientCompleted = false

            if (bookmark.recipe_source === 'master') {
              const [masterRecipe, progress] = await Promise.all([
                this.prisma.masterCookSelfRecipe.findFirst({
                  where:  { id: bookmark.reference_id, deleted_at: null },
                  select: {
                    id:          true,
                    recipe_uuid: true,
                    title:       true,
                    description: true,
                    image_url:   true,
                    category:    true,
                    rating:      true,
                    meta:        true,
                    ingredients: true,
                  },
                }),
                this.prisma.userCookSelfProgress.findFirst({
                  where: {
                    user_id: userId,
                    master_recipe_id: bookmark.reference_id,
                  },
                  select: {
                    checked_ingredients: true,
                  },
                }),
              ])

              if (masterRecipe) {
                const ingredients = (this.safeJsonParse(masterRecipe.ingredients, []) as any[]).map((ingredient: any) => ({
                  ...ingredient,
                  checked: (this.safeJsonParse(progress?.checked_ingredients, []) as string[]).includes(ingredient.id),
                }))

                isIngredientCompleted = this.isIngredientCompleted(ingredients)

                const { ingredients: _ingredients, id: _id, ...recipeSummary } = masterRecipe
                reference = recipeSummary
              }
            } else if (bookmark.recipe_source === 'user') {
              const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
                where: { id: bookmark.reference_id, user_id: userId },
              })
              if (userRecipe) {
                let parsed: any = this.safeJsonParse(userRecipe.recipes, null)
                parsed = this.safeJsonParse(parsed, parsed)
                const recipe: any = Array.isArray(parsed) ? parsed[0] : parsed

                isIngredientCompleted = this.isIngredientCompleted(recipe?.ingredients ?? [])

                reference = {
                  recipe_uuid: userRecipe.recipe_uuid,
                  title:       recipe?.title                  ?? null,
                  description: recipe?.description            ?? null,
                  image_url:   recipe?.image?.thumbnail       ?? recipe?.image_url ?? null,
                  category:    recipe?.category               ?? null,
                  rating:      recipe?.rating                 ?? null,
                  meta:        recipe?.meta                   ?? null,
                }
              }
            }

            return {
              bookmark_uuid: bookmark.bookmark_uuid,
              type:          bookmark.type,
              recipe_source: bookmark.recipe_source,
              is_ingredient_completed: isIngredientCompleted,
              created_at:    bookmark.created_at,
              recipe:        reference,
            }
          }

          return {
            bookmark_uuid: bookmark.bookmark_uuid,
            type:          bookmark.type,
            created_at:    bookmark.created_at,
          }
        })
      )

      return {
        message: 'Data bookmark',
        data,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        summary: {
          total_eat_out_restaurant: totalEatOutRestaurant,
          total_recipe:             totalRecipe,
        },
      }
    } catch (err: any) {
      console.error('[bookmark findAll] error:', err.message, err.stack)
      throw err
    }
  }

  async create(userId: bigint, dto: CreateBookmarkDto) {
    if (dto.type === 'eat_out_restaurant') {
      return this.createEatOutRestaurantBookmark(userId, dto)
    }
    return this.createReferenceBookmark(userId, dto)
  }

  private async createEatOutRestaurantBookmark(userId: bigint, dto: CreateBookmarkDto) {
    if (!dto.eat_out_uuid) {
      throw new BadRequestException('eat_out_uuid wajib diisi')
    }

    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: dto.eat_out_uuid, deleted_at: null },
    })
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    let restaurant: any = null
    if (dto.restaurant_uuid) {
      restaurant = await this.prisma.restaurant.findUnique({
        where: { restaurant_uuid: dto.restaurant_uuid },
      })
      if (!restaurant) throw new NotFoundException('Restaurant tidak ditemukan')
    }

    const eatOutRestaurant = await this.prisma.eatOutRestaurant.findFirst({
      where: {
        eat_out_id: eatOut.id,
        ...(restaurant && { restaurant_id: restaurant.id }),
      },
    })
    if (!eatOutRestaurant) throw new NotFoundException('Relasi eat out & restaurant tidak ditemukan')

    const existing = await this.prisma.bookmark.findFirst({
      where: {
        user_id:               BigInt(userId.toString()),
        type:                  'eat_out_restaurant',
        eat_out_restaurant_id: eatOutRestaurant.id,
      },
    })
    if (existing) throw new ConflictException('Sudah dibookmark')

    const data = await this.prisma.bookmark.create({
      data: {
        user_id:               userId,
        type:                  'eat_out_restaurant',
        eat_out_restaurant_id: eatOutRestaurant.id,
      },
      include: {
        eatOutRestaurant: {
          include: {
            eatOut: {
              select: {
                eat_out_uuid:   true,
                title:          true,
                title_friendly: true,
                description:    true,
                price:          true,
                rating:         true,
                category:       true,
                type_mood:      true,
                image_url:      true,
              }
            },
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
            },
          }
        },
      }
    })

    return { message: 'Bookmark berhasil ditambahkan', data }
  }

  private async createReferenceBookmark(userId: bigint, dto: CreateBookmarkDto) {
    if (!dto.reference_uuid) {
      throw new BadRequestException('reference_uuid wajib diisi')
    }

    let referenceId: bigint
    let recipeSource: string | undefined

    if (dto.type === 'recipe') {
      const [masterRecipe, userRecipe] = await Promise.all([
        this.prisma.masterCookSelfRecipe.findFirst({
          where: { recipe_uuid: dto.reference_uuid, deleted_at: null },
        }),
        this.prisma.cookSelfRecipe.findFirst({
          where: { recipe_uuid: dto.reference_uuid, user_id: userId },
        }),
      ])

      if (masterRecipe) {
        referenceId  = masterRecipe.id
        recipeSource = 'master'
      } else if (userRecipe) {
        referenceId  = userRecipe.id
        recipeSource = 'user'
      } else {
        throw new NotFoundException('Recipe tidak ditemukan')
      }
    } else {
      throw new BadRequestException('Type tidak valid')
    }

    const existing = await this.prisma.bookmark.findFirst({
      where: { user_id: userId, type: dto.type, reference_id: referenceId },
    })
    if (existing) throw new ConflictException('Item sudah dibookmark')

    const data = await this.prisma.bookmark.create({
      data: {
        user_id:      userId,
        type:         dto.type,
        reference_id: referenceId,
        ...(recipeSource && { recipe_source: recipeSource }),
      },
    })

    return { message: 'Bookmark berhasil ditambahkan', data }
  }

  async remove(userId: bigint, uuid: string) {
    const bookmark = await this.prisma.bookmark.findUnique({
      where: { bookmark_uuid: uuid },
    })

    if (!bookmark || bookmark.user_id !== userId) {
      throw new NotFoundException('Bookmark tidak ditemukan')
    }

    await this.prisma.bookmark.delete({ where: { bookmark_uuid: uuid } })

    return { message: 'Bookmark berhasil dihapus', data: null }
  }
}
