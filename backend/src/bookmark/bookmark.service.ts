import { Injectable, NotFoundException, ConflictException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateBookmarkDto, QueryBookmarkDto } from './dto/bookmark.dto'

@Injectable()
export class BookmarkService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: bigint, query: QueryBookmarkDto) {
    const where: any = { user_id: userId }
    if (query.type) where.type = query.type

    const bookmarks = await this.prisma.bookmark.findMany({
      where,
      orderBy: { created_at: 'desc' },
    })

    const populated = await Promise.all(
      bookmarks.map(async (bookmark) => {
        let reference = null

        if (bookmark.type === 'food_drink') {
          reference = await this.prisma.foodDrink.findFirst({
            where: { id: bookmark.reference_id, deleted_at: null },
          })
        } else if (bookmark.type === 'eat_out') {
          reference = await this.prisma.eatOut.findFirst({
            where: { id: bookmark.reference_id, deleted_at: null },
          })
        } else if (bookmark.type === 'recipe') {
          reference = await this.prisma.masterCookSelfRecipe.findFirst({
            where: { id: bookmark.reference_id, deleted_at: null },
          })
        }

        return { ...bookmark, reference }
      })
    )

    return { message: 'Data bookmark', data: populated }
  }

  async create(userId: bigint, dto: CreateBookmarkDto) {
    // Cari reference by uuid → ambil id-nya
    const reference = await this.validateReference(dto.type, dto.reference_uuid)

    // Cek duplikat
    const existing = await this.prisma.bookmark.findUnique({
      where: {
        user_id_type_reference_id: {
          user_id:      userId,
          type:         dto.type,
          reference_id: reference.id,
        },
      },
    })
    if (existing) throw new ConflictException('Item sudah dibookmark')

    const data = await this.prisma.bookmark.create({
      data: {
        user_id:      userId,
        type:         dto.type,
        reference_id: reference.id,  // simpan id bukan uuid
      },
    })

    return { message: 'Bookmark berhasil ditambahkan', data: { ...data, reference } }
  }

  async remove(userId: bigint, uuid: string) {
    const bookmark = await this.prisma.bookmark.findUnique({
      where: { bookmark_uuid: uuid },
    })

    if (!bookmark || bookmark.user_id !== userId) {
      throw new NotFoundException('Bookmark tidak ditemukan')
    }

    await this.prisma.bookmark.delete({
      where: { bookmark_uuid: uuid },
    })

    return { message: 'Bookmark berhasil dihapus', data: null }
  }

  private async validateReference(type: string, referenceUuid: string) {
    let reference = null

    if (type === 'food_drink') {
      reference = await this.prisma.foodDrink.findFirst({
        where: { food_drink_uuid: referenceUuid, deleted_at: null },
      })
    } else if (type === 'eat_out') {
      reference = await this.prisma.eatOut.findFirst({
        where: { eat_out_uuid: referenceUuid, deleted_at: null },
      })
    } else if (type === 'recipe') {
      reference = await this.prisma.masterCookSelfRecipe.findFirst({
        where: { recipe_uuid: referenceUuid, deleted_at: null },
      })
    }

    if (!reference) throw new NotFoundException(`Data ${type} tidak ditemukan`)

    return reference
  }
}