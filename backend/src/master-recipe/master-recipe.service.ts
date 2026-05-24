import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateMasterRecipeDto, UpdateMasterRecipeDto, QueryMasterRecipeDto, QueryUserRecipeDto } from './dto/master-recipe.dto'

@Injectable()
export class MasterRecipeService {
  constructor(private prisma: PrismaService) {}

  // ==================== MASTER RECIPE (ADMIN) ====================

  async findAll(query: QueryMasterRecipeDto) {
    const { page = 1, limit = 10, search } = query
    const skip = (page - 1) * limit

    const where: any = { deleted_at: null }
    if (search) where.title = { contains: search }

    const [data, total] = await Promise.all([
      this.prisma.masterCookSelfRecipe.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: {
          _count: {
            select: { likes: true },
          },
        },
      }),
      this.prisma.masterCookSelfRecipe.count({ where }),
    ])

    const enriched = data.map(({ _count, ...recipe }) => ({
      ...recipe,
      total_likes: _count.likes,
    }))

    return {
      message: 'Data master recipe',
      data:    enriched,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async findOne(uuid: string) {
    const recipe = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: uuid },
    })
    if (!recipe || recipe.deleted_at) throw new NotFoundException('Recipe tidak ditemukan')
    return { message: 'Detail master recipe', data: recipe }
  }

  private parseJson(val: any, fallback: any = {}) {
    if (!val) return fallback
    if (typeof val === 'string') {
      try { return JSON.parse(val) } catch { return fallback }
    }
    return val
  }

  async create(dto: CreateMasterRecipeDto, imageUrl?: string) {
    const data = await this.prisma.masterCookSelfRecipe.create({
      data: {
        title:       dto.title,
        category:    this.parseJson(dto.category, {}),
        description: dto.description ?? '',
        image_url:   imageUrl ?? null,
        meta:        this.parseJson(dto.meta, {}),
        ingredients: this.parseJson(dto.ingredients, []),
        steps:       this.parseJson(dto.steps, []),
        flavour:     this.parseJson(dto.flavour, {}),
        rating:      Number(dto.rating ?? 0),
        source:      dto.source ?? 'manual',
      },
    })
    return { message: 'Master recipe berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateMasterRecipeDto, imageUrl?: string) {
    await this.findOne(uuid)
    const data = await this.prisma.masterCookSelfRecipe.update({
      where: { recipe_uuid: uuid },
      data: {
        ...(dto.title       !== undefined && { title:       dto.title }),
        ...(dto.category    !== undefined && { category:    this.parseJson(dto.category, {}) }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(imageUrl        !== undefined && { image_url:   imageUrl }),
        ...(dto.meta        !== undefined && { meta:        this.parseJson(dto.meta, {}) }),
        ...(dto.ingredients !== undefined && { ingredients: this.parseJson(dto.ingredients, []) }),
        ...(dto.steps       !== undefined && { steps:       this.parseJson(dto.steps, []) }),
        ...(dto.flavour     !== undefined && { flavour:     this.parseJson(dto.flavour, {}) }),
        ...(dto.rating      !== undefined && { rating:      Number(dto.rating) }),
        ...(dto.source      !== undefined && { source:      dto.source }),
      },
    })
    return { message: 'Master recipe berhasil diupdate', data }
  }

  async remove(uuid: string) {
    await this.findOne(uuid)
    await this.prisma.masterCookSelfRecipe.update({
      where: { recipe_uuid: uuid },
      data:  { deleted_at: new Date() },
    })
    return { message: 'Master recipe berhasil dihapus', data: null }
  }

  // ==================== USER RECIPE (READ ONLY) ====================

  async findAllUserRecipes(query: QueryUserRecipeDto) {
    const { page = 1, limit = 10, search, user_id } = query
    const skip = (page - 1) * limit

    const where: any = {}
    if (search)  where.request_message = { contains: search }
    if (user_id) where.user_id = user_id

    const [data, total] = await Promise.all([
      this.prisma.cookSelfRecipe.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: {
          user: {
            select: {
              id:        true,
              user_uuid: true,
              name:      true,
              email:     true,
            },
          },
        },
      }),
      this.prisma.cookSelfRecipe.count({ where }),
    ])

    return {
      message: 'Data user recipe',
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async findOneUserRecipe(uuid: string) {
    const recipe = await this.prisma.cookSelfRecipe.findUnique({
      where:   { recipe_uuid: uuid },
      include: {
        user: {
          select: {
            id:        true,
            user_uuid: true,
            name:      true,
            email:     true,
          },
        },
      },
    })
    if (!recipe) throw new NotFoundException('User recipe tidak ditemukan')
    return { message: 'Detail user recipe', data: recipe }
  }
}