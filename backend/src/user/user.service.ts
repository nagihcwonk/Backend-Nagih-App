import { Injectable, NotFoundException, ConflictException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryUserDto } from './dto/query-user.dto'
import { ChangePasswordDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto'
import * as bcrypt from 'bcryptjs'
import { BadRequestException } from '@nestjs/common'

// Field yang tidak boleh dikembalikan ke client
const excludeFields = {
  password:     true,
  refreshToken: true,
  firebase_uid: true,
}

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  private async clearAuditFields(delegate: any, userId: bigint) {
    await Promise.all([
      delegate.updateMany({ where: { created_by: userId }, data: { created_by: null } }),
      delegate.updateMany({ where: { updated_by: userId }, data: { updated_by: null } }),
      delegate.updateMany({ where: { deleted_by: userId }, data: { deleted_by: null } }),
    ])
  }

  async findAll(query: QueryUserDto) {
    const { page = 1, limit = 10, search, status } = query
    const skip = (page - 1) * limit

    const where: any = { deleted_at: null }

    if (search) {
      where.OR = [
        { name:  { contains: search } },
        { email: { contains: search } },
      ]
    }

    if (status) where.status = status

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        omit: excludeFields,
      }),
      this.prisma.user.count({ where }),
    ])

    return {
      message: 'Data user',
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async findOne(uuid: string) {
    const user = await this.prisma.user.findUnique({
      where:  { user_uuid: uuid },
      omit:   excludeFields,
      include: {
        tastePalette: true,
        onboarding:   { select: { completed: true, created_at: true } },
      },
    })
    if (!user) throw new NotFoundException('User tidak ditemukan')
    return { message: 'Detail user', data: user }
  }

  async update(uuid: string, dto: UpdateUserDto) {
    await this.findOne(uuid)

    if (dto.email) {
      const existing = await this.prisma.user.findFirst({
        where: { email: dto.email, NOT: { user_uuid: uuid } }
      })
      if (existing) throw new ConflictException('Email sudah digunakan')
    }

    const data = await this.prisma.user.update({
      where: { user_uuid: uuid },
      data:  dto,
      omit:  excludeFields,
    })

    return { message: 'User berhasil diupdate', data }
  }

  async updateStatus(uuid: string, dto: UpdateUserStatusDto) {
    await this.findOne(uuid)

    const data = await this.prisma.user.update({
      where: { user_uuid: uuid },
      data:  { status: dto.status },
      omit:  excludeFields,
    })

    return { message: `Status user berhasil diubah menjadi ${dto.status}`, data }
  }

  async updateByUserId(userId: number, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User tidak ditemukan')
    return this.update(user.user_uuid, dto)
  }

  async removeByUserId(userId: number) {
    const user = await this.prisma.user.findUnique({
      where:  { id: userId },
      select: { id: true },
    })
    if (!user) throw new NotFoundException('User tidak ditemukan')

    const userRecipes = await this.prisma.cookSelfRecipe.findMany({
      where:  { user_id: user.id },
      select: { id: true },
    })

    await this.prisma.$transaction(async tx => {
      const userRecipeIds = userRecipes.map(recipe => recipe.id)

      if (userRecipeIds.length > 0) {
        await tx.bookmark.deleteMany({
          where: {
            type:          'recipe',
            recipe_source: 'user',
            reference_id:  { in: userRecipeIds },
          },
        })
      }

      await Promise.all([
        this.clearAuditFields(tx.user, user.id),
        this.clearAuditFields(tx.session, user.id),
        this.clearAuditFields(tx.onboarding, user.id),
        this.clearAuditFields(tx.tastePalette, user.id),
        this.clearAuditFields(tx.restaurant, user.id),
        this.clearAuditFields(tx.eatOut, user.id),
        this.clearAuditFields(tx.eatOutRestaurant, user.id),
        this.clearAuditFields(tx.masterTasteProfiles, user.id),
        this.clearAuditFields(tx.systemSetting, user.id),
      ])

      await tx.user.delete({
        where: { id: user.id },
      })
    })

    return { message: 'User berhasil dihapus', data: null }
  }

  async getProfile(userId: number) {
    const [user, favoriteCategories] = await Promise.all([
      this.prisma.user.findUnique({
        where:  { id: userId },
        omit:   excludeFields,
        include: {
          tastePalette: true,
          onboarding:   { select: { completed: true, answers: true, created_at: true } },
          eatOutLikes:  { where: { is_liked: true }, select: { eat_out_id: true } },
        },
      }),
      this.getFavoriteCategories(userId),
    ])

    if (!user) throw new NotFoundException('User tidak ditemukan')

    return {
      message: 'Profil user',
      data: {
        ...user,
        total_likes:          user.eatOutLikes.length,
        eatOutLikes:          undefined,
        favorite_categories:  favoriteCategories,
      },
    }
  }

  // ==================== FAVORITE CATEGORIES ====================

  private async getFavoriteCategories(userId: number): Promise<string[]> {
    // Ambil kategori dari eat-out yang di-like
    const eatOutLikes = await this.prisma.eatOutLike.findMany({
      where:   { user_id: userId, is_liked: true },
      include: {
        eatOut: { select: { category: true, title: true } },
      },
    })

    // Ambil kategori dari master recipe yang di-like
    const recipeLikes = await this.prisma.cookSelfLike.findMany({
      where:   { user_id: userId, is_liked: true, master_recipe_id: { not: null } },
      include: {
        masterRecipe: { select: { category: true, title: true } },
      },
    })

    // Hitung frekuensi kemunculan tiap kategori
    const freq: Record<string, number> = {}

    // Dari eat-out: pakai category field
    for (const like of eatOutLikes) {
      const cat = like.eatOut?.category
      if (cat) freq[cat] = (freq[cat] ?? 0) + 1
    }

    // Dari master recipe: pakai category.main atau category.sub (JSON)
    for (const like of recipeLikes) {
      const cat = like.masterRecipe?.category as any
      if (!cat) continue

      // category adalah JSON: { main, sub, author }
      if (cat.main) freq[cat.main] = (freq[cat.main] ?? 0) + 1
      if (cat.sub && cat.sub !== cat.main) freq[cat.sub] = (freq[cat.sub] ?? 0) + 1
    }

    // Sort by frekuensi, ambil top 10
    const sorted = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([category]) => category)

    return sorted
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User tidak ditemukan')

    if (user.provider) {
      throw new BadRequestException('Akun ini menggunakan login sosial, tidak bisa ganti password')
    }

    const isMatch = await bcrypt.compare(dto.old_password, user.password)
    if (!isMatch) throw new BadRequestException('Password lama tidak sesuai')

    if (dto.new_password !== dto.confirm_password) {
      throw new BadRequestException('Konfirmasi password tidak cocok')
    }

    const hashedPassword = await bcrypt.hash(dto.new_password, 10)

    await this.prisma.user.update({
      where: { id: userId },
      data:  { password: hashedPassword },
    })

    return { message: 'Password berhasil diubah', data: null }
  }
}
