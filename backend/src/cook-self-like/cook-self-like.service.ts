import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ToggleCookSelfLikeDto } from './dto/cook-self-like.dto'

@Injectable()
export class CookSelfLikeService {
  constructor(private prisma: PrismaService) {}

  async toggleLike(userId: number, dto: ToggleCookSelfLikeDto) {
    const { masterRecipeId, userRecipeId } = await this.resolveRecipe(dto.recipe_uuid, userId)
  
    if (masterRecipeId) {
      // Like ke master recipe
      await this.prisma.cookSelfLike.upsert({
        where: {
          user_id_master_recipe_id: {
            user_id:          userId,
            master_recipe_id: masterRecipeId,
          },
        },
        update: { is_liked: dto.is_liked },
        create: {
          user_id:          userId,
          master_recipe_id: masterRecipeId,
          is_liked:         dto.is_liked,
        },
      })
    } else {
      // Like ke user recipe
      await this.prisma.cookSelfLike.upsert({
        where: {
          user_id_user_recipe_id: {
            user_id:        userId,
            user_recipe_id: userRecipeId!,
          },
        },
        update: { is_liked: dto.is_liked },
        create: {
          user_id:        userId,
          user_recipe_id: userRecipeId!,
          is_liked:       dto.is_liked,
        },
      })
    }
  
    // Catat ke history
    await this.prisma.cookSelfHistory.create({
      data: {
        user_id:          userId,
        master_recipe_id: masterRecipeId ?? null,
        user_recipe_id:   userRecipeId   ?? null,
        action:           dto.is_liked ? 'like' : 'unlike',
      },
    })
  
    return {
      message: dto.is_liked ? 'Berhasil like' : 'Berhasil unlike',
      data:    { recipe_uuid: dto.recipe_uuid, is_liked: dto.is_liked },
    }
  }

  async getStatus(userId: number, recipeUuid: string) {
    const { masterRecipeId, userRecipeId } = await this.resolveRecipe(recipeUuid, userId)
  
    let like: any = null
  
    if (masterRecipeId) {
      like = await this.prisma.cookSelfLike.findUnique({
        where: {
          user_id_master_recipe_id: { user_id: userId, master_recipe_id: masterRecipeId },
        },
      })
    } else {
      like = await this.prisma.cookSelfLike.findUnique({
        where: {
          user_id_user_recipe_id: { user_id: userId, user_recipe_id: userRecipeId! },
        },
      })
    }
  
    return {
      message: 'Status like',
      data: { recipe_uuid: recipeUuid, is_liked: like?.is_liked ?? false },
    }
  }

  async getLikedList(userId: number) {
    const likes = await this.prisma.cookSelfLike.findMany({
      where:   { user_id: userId, is_liked: true },
      orderBy: { created_at: 'desc' },
      include: {
        masterRecipe: true,
        userRecipe:   true,
      },
    })

    return {
      message: 'Daftar resep yang disukai',
      data: likes.map(l => ({
        type:        l.masterRecipe ? 'master' : 'user',
        recipe_uuid: l.masterRecipe?.recipe_uuid ?? l.userRecipe?.recipe_uuid,
        recipe:      l.masterRecipe ?? l.userRecipe,
      })),
      meta: { total: likes.length },
    }
  }

  // ==================== HELPER ====================

  private async resolveRecipe(recipeUuid: string, userId: number) {
    // Cek master dulu
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })
    if (master) return { masterRecipeId: master.id, userRecipeId: null }

    // Cek user recipe
    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (userRecipe) return { masterRecipeId: null, userRecipeId: userRecipe.id }

    throw new NotFoundException('Resep tidak ditemukan')
  }
}