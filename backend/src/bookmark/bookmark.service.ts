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
  
    // Populate reference untuk recipe & food_drink
    const populated = await Promise.all(
      bookmarks.map(async (bookmark) => {
        if (bookmark.type === 'food_drink' && bookmark.reference_id) {
          const reference = await this.prisma.foodDrink.findFirst({
            where: { id: bookmark.reference_id, deleted_at: null },
          })
          return { ...bookmark, reference }
        }
  
        if (bookmark.type === 'recipe' && bookmark.reference_id) {
          const reference = await this.prisma.masterCookSelfRecipe.findFirst({
            where: { id: bookmark.reference_id, deleted_at: null },
          })
          return { ...bookmark, reference }
        }
  
        return bookmark
      })
    )
  
    return {
      message: 'Data bookmark',
      data: populated,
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
    if (!dto.eat_out_restaurant_uuid) {
      throw new BadRequestException('eat_out_restaurant_uuid wajib diisi')
    }

    // Cari id dari uuid
    const eatOutRestaurant = await this.prisma.eatOutRestaurant.findUnique({
      where: { eat_out_restaurant_uuid: dto.eat_out_restaurant_uuid },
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
        },
      }
    })
    if (!eatOutRestaurant) throw new NotFoundException('Data tidak ditemukan')

    // Cek duplikat
    const existing = await this.prisma.bookmark.findFirst({
      where: {
        user_id:                userId,
        type:                   'eat_out_restaurant',
        eat_out_restaurant_id:  eatOutRestaurant.id,
      },
    })
    if (existing) throw new ConflictException('Restaurant ini sudah dibookmark')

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

    if (dto.type === 'food_drink') {
      const item = await this.prisma.foodDrink.findFirst({
        where: { food_drink_uuid: dto.reference_uuid, deleted_at: null },
      })
      if (!item) throw new NotFoundException('Food & drink tidak ditemukan')
      referenceId = item.id
    } else if (dto.type === 'recipe') {
      const item = await this.prisma.masterCookSelfRecipe.findFirst({
        where: { recipe_uuid: dto.reference_uuid, deleted_at: null },
      })
      if (!item) throw new NotFoundException('Recipe tidak ditemukan')
      referenceId = item.id
    } else {
      throw new BadRequestException('Type tidak valid')
    }

    const existing = await this.prisma.bookmark.findFirst({
      where: { user_id: userId, type: dto.type, reference_id: referenceId },
    })
    if (existing) throw new ConflictException('Item sudah dibookmark')

    const data = await this.prisma.bookmark.create({
      data: { user_id: userId, type: dto.type, reference_id: referenceId },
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