import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ToggleCookSelfLikeDto } from './dto/cook-self-like.dto'

@Injectable()
export class CookSelfLikeService {
  constructor(private prisma: PrismaService) {}

  async toggleLike(userId: number, dto: ToggleCookSelfLikeDto) {
    const recipe = await this.prisma.cookSelfRecipe.findUnique({
      where: { recipe_uuid: dto.recipe_uuid },
    })
    if (!recipe) throw new NotFoundException('Resep tidak ditemukan')

    // Upsert like
    await this.prisma.cookSelfLike.upsert({
      where: {
        user_id_recipe_id: {
          user_id:   userId,
          recipe_id: recipe.id,
        },
      },
      update: { is_liked: dto.is_liked },
      create: {
        user_id:   userId,
        recipe_id: recipe.id,
        is_liked:  dto.is_liked,
      },
    })

    // Catat ke history
    await this.prisma.cookSelfHistory.create({
      data: {
        user_id:   userId,
        recipe_id: recipe.id,
        action:    dto.is_liked ? 'like' : 'unlike',
      },
    })

    return {
      message: dto.is_liked ? 'Berhasil like' : 'Berhasil unlike',
      data: {
        recipe_uuid: dto.recipe_uuid,
        is_liked:    dto.is_liked,
      },
    }
  }

  async getStatus(userId: number, recipeUuid: string) {
    const recipe = await this.prisma.cookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })
    if (!recipe) throw new NotFoundException('Resep tidak ditemukan')

    const like = await this.prisma.cookSelfLike.findUnique({
      where: {
        user_id_recipe_id: {
          user_id:   userId,
          recipe_id: recipe.id,
        },
      },
    })

    return {
      message: 'Status like',
      data: {
        recipe_uuid: recipeUuid,
        is_liked:    like?.is_liked ?? false,
      },
    }
  }

  async getLikedList(userId: number) {
    const likes = await this.prisma.cookSelfLike.findMany({
      where:   { user_id: userId, is_liked: true },
      orderBy: { created_at: 'desc' },
      include: { recipe: true },
    })

    return {
      message: 'Daftar resep yang disukai',
      data:    likes.map(l => l.recipe),
      meta:    { total: likes.length },
    }
  }
}