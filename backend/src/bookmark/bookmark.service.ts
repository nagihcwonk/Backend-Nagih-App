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

    // Populate reference data per type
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

    return {
      message: 'Data bookmark',
      data: populated,
    }
  }

  async create(userId: bigint, dto: CreateBookmarkDto) {
    // Validasi reference exists
    await this.validateReference(dto.type, dto.reference_id)

    // Cek duplikat
    const existing = await this.prisma.bookmark.findUnique({
      where: {
        user_id_type_reference_id: {
          user_id:      userId,
          type:         dto.type,
          reference_id: dto.reference_id,
        },
      },
    })
    if (existing) throw new ConflictException('Item sudah dibookmark')

    const data = await this.prisma.bookmark.create({
      data: {
        user_id:      userId,
        type:         dto.type,
        reference_id: dto.reference_id,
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

    await this.prisma.bookmark.delete({
      where: { bookmark_uuid: uuid },
    })

    return { message: 'Bookmark berhasil dihapus', data: null }
  }

  private async validateReference(type: string, referenceId: number) {
    let exists = null

    if (type === 'food_drink') {
      exists = await this.prisma.foodDrink.findFirst({
        where: { id: referenceId, deleted_at: null },
      })
    } else if (type === 'eat_out') {
      exists = await this.prisma.eatOut.findFirst({
        where: { id: referenceId, deleted_at: null },
      })
    } else if (type === 'recipe') {
      exists = await this.prisma.masterCookSelfRecipe.findFirst({
        where: { id: referenceId, deleted_at: null },
      })
    }

    if (!exists) throw new NotFoundException(`Data ${type} tidak ditemukan`)
  }
}