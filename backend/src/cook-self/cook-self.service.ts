import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { RequestRecipeDto, QueryCookSelfDto, UpdateStepDto, UpdateIngredientDto } from './dto/cook-self.dto'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'

@Injectable()
export class CookSelfService {
  private readonly logger = new Logger(CookSelfService.name)
  private readonly n8nUrl = 'https://n8n.nagih.tech/webhook/image-generator-masak'

  constructor(private prisma: PrismaService) {}

  // ==================== REQUEST RESEP ====================

  async requestRecipe(userId: number, dto: RequestRecipeDto) {
    const isFirstTime = !dto.message?.trim()
    // const sessionId   = dto.session_id ?? `user-${userId}-${uuidv4()}`
    const sessionId   = '12343231'

    return isFirstTime
      ? this.generateMasterRecipes(userId, sessionId)
      : this.generateUserRecipe(userId, dto.message!.trim(), sessionId)
  }

  // ==================== GENERATE MASTER (FIRST TIME / SYSTEM) ====================

  private async generateMasterRecipes(userId: number, sessionId: string) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    // Kalau master sudah banyak → pakai yang ada, filter by match score
    const existingMasters = await this.prisma.masterCookSelfRecipe.findMany({
      where:   { deleted_at: null },
      take:    20,
      orderBy: { created_at: 'desc' },
    })

    if (existingMasters.length >= 5 && tastePalette) {
      const scored = existingMasters
        .map(m => ({
          master:          m,
          cook_percentage: this.calcMatchScore({ flavour: m.flavour }, tastePalette),
        }))
        .sort((a, b) => b.cook_percentage - a.cook_percentage)
        .slice(0, 5)

      this.logger.log(`Using ${scored.length} existing masters for user ${userId}`)

      return {
        message:    'Resep dari koleksi general',
        type:       'master',
        session_id: sessionId,
        data: scored.map(s => ({
          recipe_uuid:     s.master.recipe_uuid,
          cook_percentage: s.cook_percentage,
          type:            'master',
          recipe:          s.master,
        })),
      }
    }

    // Generate baru dari n8n dengan 5 variasi
    const variations = await this.buildVariationMessages(userId)
    this.logger.log(`Generating new master recipes for user ${userId}`)

    let allRecipes: any[] = []
    try {
      const responses = await Promise.all(
        variations.map((msg, i) =>
          axios.post(this.n8nUrl, { message: msg, sessionId: `${sessionId}-${i}` }, { timeout: 60000 })
        )
      )

      responses.forEach(r => {
        const data = r.data
        const recs = Array.isArray(data) ? data : [data]
        allRecipes.push(...recs)
      })
    } catch (error) {
      this.logger.error(`n8n request failed:`, error)
      throw new ServiceUnavailableException('Layanan resep sedang tidak tersedia, coba lagi nanti')
    }

    // Simpan ke MasterCookSelfRecipe — skip duplicate by title
    const savedMasters = await Promise.all(
      allRecipes.map(async recipe => {
        const existing = await this.prisma.masterCookSelfRecipe.findFirst({
          where: { title: recipe.title, deleted_at: null },
        })
        if (existing) return existing

        return this.prisma.masterCookSelfRecipe.create({
          data: {
            title:       recipe.title       ?? 'Resep',
            category:    recipe.category    ?? {},
            description: recipe.description ?? '',
            image_url:   recipe.image?.thumbnail ?? null,
            meta:        recipe.meta        ?? {},
            // Bersihkan field checked/status — disimpan per user di UserCookSelfProgress
            ingredients: this.stripIngredients(recipe.ingredients ?? []),
            steps:       this.stripSteps(recipe.steps ?? []),
            flavour:     recipe.flavour     ?? {},
            rating:      recipe.rating      ?? 0,
            source:      'system_generated',
          },
        })
      })
    )

    return {
      message:    'Resep general berhasil dibuat',
      type:       'master',
      session_id: sessionId,
      data: savedMasters.map(m => ({
        recipe_uuid:     m.recipe_uuid,
        cook_percentage: tastePalette ? this.calcMatchScore({ flavour: m.flavour }, tastePalette) : 80,
        type:            'master',
        recipe:          m,
      })),
    }
  }

  // ==================== GENERATE USER RECIPE (SEARCH MANUAL) ====================

  private async generateUserRecipe(userId: number, message: string, sessionId: string) {
    this.logger.log(`User search for user ${userId}: "${message}"`)

    let recipes: any[]
    try {
      const response = await axios.post(
        this.n8nUrl,
        { message, sessionId },
        { timeout: 60000 },
      )
      const data = response.data
      recipes    = Array.isArray(data) ? data : [data]
    } catch (error) {
      this.logger.error(`n8n request failed:`, error)
      throw new ServiceUnavailableException('Layanan resep sedang tidak tersedia, coba lagi nanti')
    }

    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    // Simpan setiap resep sebagai record terpisah di CookSelfRecipe
    const saved = await Promise.all(
      recipes.map(recipe => {
        const enriched = tastePalette
          ? { ...recipe, cook_percentage: recipe.cook_percentage ?? this.calcMatchScore(recipe, tastePalette) }
          : recipe

        return this.prisma.cookSelfRecipe.create({
          data: {
            user_id:         userId,
            session_id:      sessionId,
            request_message: message,
            recipes:         [enriched],
          },
        })
      })
    )

    return {
      message:    'Resep berhasil dibuat',
      type:       'user',
      session_id: sessionId,
      data: saved.map(s => ({
        recipe_uuid: s.recipe_uuid,
        type:        'user',
        recipe:      (s.recipes as any[])[0],
      })),
    }
  }

  // ==================== GET DETAIL (AUTO DETECT) ====================

  async getDetail(userId: number, recipeUuid: string) {
    // Cek master dulu
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })

    if (master) {
      // Ambil progress user
      const progress = await this.prisma.userCookSelfProgress.findUnique({
        where: { user_id_master_recipe_id: { user_id: userId, master_recipe_id: master.id } },
      })

      const checkedIngredients = (progress?.checked_ingredients as string[]) ?? []
      const doneSteps          = (progress?.done_steps as number[])          ?? []

      return {
        message: 'Detail resep',
        type:    'master',
        data: {
          ...master,
          ingredients: (master.ingredients as any[]).map(ing => ({
            ...ing,
            checked: checkedIngredients.includes(ing.id),
          })),
          steps: (master.steps as any[]).map(step => ({
            ...step,
            status: doneSteps.includes(step.step) ? 'done' : 'pending',
          })),
          progress_status: progress?.status ?? 'in_progress',
        },
      }
    }

    // Cek user recipe
    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!userRecipe) throw new NotFoundException('Resep tidak ditemukan')

    return {
      message: 'Detail resep',
      type:    'user',
      data:    userRecipe,
    }
  }

  // ==================== UPDATE INGREDIENT (AUTO DETECT) ====================

  async updateIngredient(userId: number, recipeUuid: string, ingredientId: string, checked: boolean) {
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })

    if (master) {
      return this.updateMasterIngredient(userId, master, ingredientId, checked)
    }

    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!userRecipe) throw new NotFoundException('Resep tidak ditemukan')

    return this.updateUserIngredient(userRecipe, ingredientId, checked)
  }

  private async updateMasterIngredient(userId: number, master: any, ingredientId: string, checked: boolean) {
    const progress = await this.prisma.userCookSelfProgress.upsert({
      where:  { user_id_master_recipe_id: { user_id: userId, master_recipe_id: master.id } },
      create: { user_id: userId, master_recipe_id: master.id },
      update: {},
    })

    let list = (progress.checked_ingredients as string[]) ?? []
    list     = checked ? [...new Set([...list, ingredientId])] : list.filter(id => id !== ingredientId)

    await this.prisma.userCookSelfProgress.update({
      where: { id: progress.id },
      data:  { checked_ingredients: list },
    })

    return { message: 'Status bahan diupdate', data: { ingredient_id: ingredientId, checked } }
  }

  private async updateUserIngredient(userRecipe: any, ingredientId: string, checked: boolean) {
    const recipes   = userRecipe.recipes as any[]
    const ingredient = recipes[0]?.ingredients?.find((i: any) => i.id === ingredientId)
    if (ingredient) ingredient.checked = checked

    await this.prisma.cookSelfRecipe.update({
      where: { id: userRecipe.id },
      data:  { recipes },
    })

    return { message: 'Status bahan diupdate', data: { ingredient_id: ingredientId, checked } }
  }

  // ==================== UPDATE STEP (AUTO DETECT) ====================

  async updateStep(userId: number, recipeUuid: string, stepNumber: number, status: 'pending' | 'done') {
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })

    if (master) {
      return this.updateMasterStep(userId, master, stepNumber, status)
    }

    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!userRecipe) throw new NotFoundException('Resep tidak ditemukan')

    return this.updateUserStep(userRecipe, stepNumber, status)
  }

  private async updateMasterStep(userId: number, master: any, stepNumber: number, status: 'pending' | 'done') {
    const progress = await this.prisma.userCookSelfProgress.upsert({
      where:  { user_id_master_recipe_id: { user_id: userId, master_recipe_id: master.id } },
      create: { user_id: userId, master_recipe_id: master.id },
      update: {},
    })

    let doneSteps = (progress.done_steps as number[]) ?? []
    doneSteps     = status === 'done'
      ? [...new Set([...doneSteps, stepNumber])]
      : doneSteps.filter(n => n !== stepNumber)

    const totalSteps    = (master.steps as any[]).length
    const newStatus     = doneSteps.length === totalSteps ? 'completed' : 'in_progress'

    await this.prisma.userCookSelfProgress.update({
      where: { id: progress.id },
      data:  { done_steps: doneSteps, status: newStatus },
    })

    return {
      message: 'Status step diupdate',
      data: { step_number: stepNumber, status, progress_status: newStatus },
    }
  }

  private async updateUserStep(userRecipe: any, stepNumber: number, status: 'pending' | 'done') {
    const recipes = userRecipe.recipes as any[]
    const step    = recipes[0]?.steps?.find((s: any) => s.step === stepNumber)
    if (step) step.status = status

    await this.prisma.cookSelfRecipe.update({
      where: { id: userRecipe.id },
      data:  { recipes },
    })

    return { message: 'Status step diupdate', data: { step_number: stepNumber, status } }
  }

  // ==================== HISTORY USER SEARCH ====================

  async getHistory(userId: number, query: QueryCookSelfDto) {
    const { page = 1, limit = 10 } = query
    const skip = (page - 1) * limit

    const [data, total] = await Promise.all([
      this.prisma.cookSelfRecipe.findMany({
        where:   { user_id: userId },
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.cookSelfRecipe.count({ where: { user_id: userId } }),
    ])

    return {
      message: 'Riwayat resep search user',
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  // ==================== HELPERS ====================

  private stripIngredients(ingredients: any[]) {
    return ingredients.map(({ checked, ...rest }) => rest)
  }

  private stripSteps(steps: any[]) {
    return steps.map(({ status, ...rest }) => rest)
  }

  private async buildVariationMessages(userId: number): Promise<string[]> {
    const tastePalette = await this.prisma.tastePalette.findUnique({ where: { user_id: userId } })
    const tasteType = tastePalette
      ? (Array.isArray(tastePalette.taste_type)
          ? (tastePalette.taste_type as string[]).join(', ')
          : tastePalette.taste_type)
      : 'rumahan'

    return [
      `Resep makanan utama (nasi/mie) yang ${tasteType}`,
      `Resep sup atau berkuah yang ${tasteType}`,
      `Resep tumisan sayur yang ${tasteType}`,
      `Resep lauk pauk (ayam/ikan/daging) yang ${tasteType}`,
      `Resep camilan atau jajanan rumahan yang ${tasteType}`,
    ]
  }

  private calcMatchScore(recipe: any, tastePalette: any): number {
    const flavour = recipe.flavour
    if (!flavour) return 80

    const dims = [
      { val: tastePalette.spicy,                 rec: flavour.pedas                ?? 0, weight: 0.25 },
      { val: tastePalette.savory,                rec: flavour.gurih                ?? 0, weight: 0.25 },
      { val: tastePalette.bear_fruit,            rec: flavour.berkuah              ?? 0, weight: 0.20 },
      { val: tastePalette.sweet,                 rec: flavour.manis                ?? 0, weight: 0.15 },
      { val: tastePalette.strong_odor_tolerance, rec: flavour.toleransi_aroma_kuat ?? 0, weight: 0.15 },
    ]

    let score = 0
    for (const dim of dims) {
      score += Math.max(0, (1 - Math.abs(dim.val - dim.rec) / 10)) * 100 * dim.weight
    }
    return Math.round(score)
  }
}