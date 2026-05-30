import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateBookmarkDto, QueryBookmarkDto } from './dto/bookmark.dto'

@Injectable()
export class BookmarkService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: bigint, query: QueryBookmarkDto) {
    const where: any = { user_id: userId }
    if (query.type) where.type = query.type

    const [bookmarks, totalEatOutRestaurant, totalRecipe] = await Promise.all([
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
      }),
      this.prisma.bookmark.count({ where: { user_id: userId, type: 'eat_out_restaurant' } }),
      this.prisma.bookmark.count({ where: { user_id: userId, type: 'recipe' } }),
    ])

    // Populate reference untuk recipe
    const populated = await Promise.all(
      bookmarks.map(async (bookmark) => {
        if (bookmark.type === 'recipe' && bookmark.reference_id) {
          let reference = null

          if (bookmark.recipe_source === 'master') {
            reference = await this.prisma.masterCookSelfRecipe.findFirst({
              where: { id: bookmark.reference_id, deleted_at: null },
            })
          } else if (bookmark.recipe_source === 'user') {
            reference = await this.prisma.cookSelfRecipe.findFirst({
              where: { id: bookmark.reference_id, user_id: userId },
            })
          }

          return { ...bookmark, reference }
        }

        return bookmark
      })
    )

    return {
      message: 'Data bookmark',
      data:    populated,
      summary: {
        total_eat_out_restaurant: totalEatOutRestaurant,
        total_recipe:             totalRecipe,
      }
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

    // Cari eat out
    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: dto.eat_out_uuid, deleted_at: null },
    })
    console.log('[bookmark] eatOut:', eatOut?.id ?? 'NOT FOUND')
    if (!eatOut) throw new NotFoundException('Eat out tidak ditemukan')

    // Cari restaurant (optional — kalau tidak dikirim, cari yang terhubung dengan eat out)
    let restaurant: any = null
    if (dto.restaurant_uuid) {
      restaurant = await this.prisma.restaurant.findUnique({
        where: { restaurant_uuid: dto.restaurant_uuid },
      })
      console.log('[bookmark] restaurant:', restaurant?.id ?? 'NOT FOUND')
      if (!restaurant) throw new NotFoundException('Restaurant tidak ditemukan')
    }

    // Cari relasi eat_out_restaurant
    const eatOutRestaurant = await this.prisma.eatOutRestaurant.findFirst({
      where: {
        eat_out_id: eatOut.id,
        ...(restaurant && { restaurant_id: restaurant.id }),
      },
    })
    console.log('[bookmark] eatOutRestaurant:', eatOutRestaurant?.id ?? 'NOT FOUND')
    if (!eatOutRestaurant) throw new NotFoundException('Relasi eat out & restaurant tidak ditemukan')

    // Cek duplikat
    console.log('[bookmark] checking duplicate...')
    let existing: any = null
    try {
      existing = await this.prisma.bookmark.findFirst({
        where: {
          user_id:               BigInt(userId.toString()),
          type:                  'eat_out_restaurant',
          eat_out_restaurant_id: eatOutRestaurant.id,
        },
      })
      console.log('[bookmark] existing:', existing?.id ?? 'none')
    } catch (err: any) {
      console.error('[bookmark] duplicate check error:', err.message, err.code)
      throw err
    }
    if (existing) throw new ConflictException('Sudah dibookmark')

    console.log('[bookmark] creating...')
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