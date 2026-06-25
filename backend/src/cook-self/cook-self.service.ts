import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { RequestRecipeDto, QueryCookSelfDto } from './dto/cook-self.dto'
import axios from 'axios'

@Injectable()
export class CookSelfService {
  private readonly logger = new Logger(CookSelfService.name)
  private readonly n8nUrl = 'https://n8n.nagih.tech/webhook/image-generator-masak'
  private readonly MAX_RETRY = 20

  constructor(private prisma: PrismaService) {}

  // ==================== REQUEST RESEP ====================

  async requestRecipe(userId: number, dto: RequestRecipeDto) {
    const isFirstTime = !dto.message?.trim()
    const sessionId   = '12343231'

    return isFirstTime
      ? this.generateMasterRecipes(userId, sessionId)
      : this.generateUserRecipe(userId, dto.message!.trim(), sessionId)
  }

  private ensureRecipeRequestSucceeded(payload: any) {
    const candidate = Array.isArray(payload) ? payload[0] : payload
    const statusCode = Number(
      candidate?.statusCode
      ?? candidate?.status
      ?? candidate?.code
      ?? candidate?.error?.statusCode
      ?? candidate?.error?.status
      ?? candidate?.error?.code,
    )

    if (statusCode === 404) {
      throw new NotFoundException(this.extractRecipeErrorMessage(candidate))
    }
  }

  private extractRecipeErrorMessage(payload: any) {
    const rawMessage =
      payload?.message
      ?? payload?.error?.message
      ?? payload?.data?.message
      ?? payload?.error

    if (Array.isArray(rawMessage)) {
      return rawMessage[0] ?? 'Resep tidak ditemukan'
    }

    return typeof rawMessage === 'string' && rawMessage.trim()
      ? rawMessage.trim()
      : 'Resep tidak ditemukan'
  }

  private handleRecipeRequestError(error: any): never {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw new NotFoundException(this.extractRecipeErrorMessage(error.response.data))
    }

    throw new ServiceUnavailableException('Layanan resep sedang tidak tersedia, coba lagi nanti')
  }

  // ==================== GENERATE MASTER (FIRST TIME / SYSTEM) ====================

  private async generateMasterRecipes(userId: number, sessionId: string) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    const TARGET      = 5
    const savedMasters: any[] = []
    let   attempt     = 0

    this.logger.log(`Generating ${TARGET} new master recipes for user ${userId}`)

    while (savedMasters.length < TARGET && attempt < this.MAX_RETRY) {
      attempt++
      this.logger.log(`n8n attempt ${attempt}, collected ${savedMasters.length}/${TARGET}`)

      const needed     = TARGET - savedMasters.length
      const variations = await this.buildVariationMessages(userId, needed)

      let batchRecipes: any[] = []
      try {
        const responses = await Promise.all(
          variations.map((msg, i) =>
            axios.post(
              this.n8nUrl,
              { message: msg, sessionId: `${sessionId}-${attempt}-${i}` },
              { timeout: 60000 },
            )
          )
        )

        responses.forEach(r => {
          const data = r.data
          this.ensureRecipeRequestSucceeded(data)
          const recs = Array.isArray(data) ? data : [data]
          batchRecipes.push(...recs)
        })
      } catch (error) {
        if (error instanceof NotFoundException) {
          throw error
        }

        this.logger.warn(`n8n attempt ${attempt} failed, retrying... Error: ${error}`)
        continue
      }

      for (const recipe of batchRecipes) {
        if (savedMasters.length >= TARGET) break

        const cleanedTitle = this.cleanTitle(recipe.title ?? 'Resep')

        const existing = await this.prisma.masterCookSelfRecipe.findFirst({
          where: { title: cleanedTitle, deleted_at: null },
        })
        if (existing) {
          this.logger.log(`Skipping duplicate: "${cleanedTitle}"`)
          continue
        }

        const saved = await this.prisma.masterCookSelfRecipe.create({
          data: {
            title:       cleanedTitle,
            category:    recipe.category    ?? {},
            description: recipe.description ?? '',
            image_url:   recipe.image?.thumbnail ?? null,
            image_type:  recipe.image?.thumbnail ? 'system' : 'ai',
            meta:        recipe.meta        ?? {},
            ingredients: this.stripIngredients(recipe.ingredients ?? []),
            steps:       this.stripSteps(recipe.steps ?? []),
            flavour:     recipe.flavour     ?? {},
            rating:      recipe.rating      ?? 0,
            source:      'system_generated',
          },
        })

        savedMasters.push(saved)
        this.logger.log(`Saved master #${savedMasters.length}: "${saved.title}"`)
      }
    }

    if (savedMasters.length === 0) {
      throw new ServiceUnavailableException('Layanan resep sedang tidak tersedia, coba lagi nanti')
    }

    if (savedMasters.length < TARGET) {
      this.logger.warn(`Only got ${savedMasters.length}/${TARGET} after ${attempt} attempts`)
    }

    return {
      message:    'Resep general berhasil dibuat',
      type:       'master',
      session_id: sessionId,
      data: savedMasters.map(m => ({
        recipe_uuid:     m.recipe_uuid,
        cook_percentage: tastePalette ? this.calcMatchScore({ flavour: m.flavour }, tastePalette) : 80,
        type:            'master',
        image_type:      m.image_url ? 'system' : 'ai',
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
      this.ensureRecipeRequestSucceeded(data)
      recipes    = Array.isArray(data) ? data : [data]
    } catch (error) {
      this.logger.error(`n8n request failed:`, error)
      if (error instanceof NotFoundException) {
        throw error
      }

      this.handleRecipeRequestError(error)
    }

    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    const saved = await Promise.all(
      recipes.map(recipe => {
        const enriched = tastePalette
          ? { ...recipe, cook_percentage: recipe.cook_percentage ?? this.calcMatchScore(recipe, tastePalette) }
          : recipe

        const imageType = recipe?.image?.thumbnail ? 'system' : 'ai'

        // Normalize ingredients dan steps dengan default checked/status
        const cleanedRecipe = {
          ...enriched,
          ingredients: (enriched.ingredients ?? []).map((ing: any) => ({ ...ing, checked: ing.checked ?? false })),
          steps:       (enriched.steps ?? []).map((step: any) => ({ ...step, status: step.status ?? 'pending' })),
        }

        return this.prisma.cookSelfRecipe.create({
          data: {
            user_id:         userId,
            session_id:      sessionId,
            request_message: message,
            recipes:         JSON.stringify([cleanedRecipe]),
            image_type:      imageType,
          },
        })
      })
    )

    return {
      message:    'Resep berhasil dibuat',
      type:       'user',
      session_id: sessionId,
      data: saved.map(s => {
        const recipe = (this.safeJsonParse(s.recipes, []) as any[])[0]
        return {
          recipe_uuid: s.recipe_uuid,
          type:        'user',
          image_type:  recipe?.image?.thumbnail ? 'system' : 'ai',
          recipe,
        }
      }),
    }
  }

  // ==================== GET DETAIL (AUTO DETECT) ====================

  async getDetail(userId: number, recipeUuid: string) {
    try {
    const master = await this.prisma.masterCookSelfRecipe.findUnique({
      where: { recipe_uuid: recipeUuid },
    })

    if (master) {
      const progress = await this.prisma.userCookSelfProgress.findUnique({
        where: { user_id_master_recipe_id: { user_id: userId, master_recipe_id: master.id } },
      })

      const checkedIngredients = this.safeJsonParse(progress?.checked_ingredients, []) as string[]
      const doneSteps          = this.safeJsonParse(progress?.done_steps, []) as number[]

      const masterBookmark = await this.prisma.bookmark.findFirst({
        where: { user_id: userId, type: 'recipe', reference_id: master.id, recipe_source: 'master' },
      })

      return {
        message: 'Detail resep',
        type:    'master',
        data: {
          ...master,
          image_type: master.image_url ? 'system' : 'ai',
          ingredients: this.buildMasterIngredientsForResponse(
            this.safeJsonParse(master.ingredients, []) as any[],
            checkedIngredients,
          ),
          steps: (this.safeJsonParse(master.steps, []) as any[]).map(step => ({
            ...step,
            status: doneSteps.includes(step.step) ? 'done' : 'pending',
          })),
          progress_status: progress?.status ?? 'in_progress',
          is_bookmarked:   !!masterBookmark,
          bookmark_uuid:   masterBookmark?.bookmark_uuid ?? null,
        },
      }
    }

    const userRecipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!userRecipe) throw new NotFoundException('Resep tidak ditemukan')

    const recipe = (this.safeJsonParse(userRecipe.recipes, []) as any[])[0]
    const userBookmark = await this.prisma.bookmark.findFirst({
      where: { user_id: userId, type: 'recipe', reference_id: userRecipe.id, recipe_source: 'user' },
    })

    return {
      message: 'Detail resep',
      type:    'user',
      data: {
        id:            userRecipe.id,
        recipe_uuid:   userRecipe.recipe_uuid,
        // Flatten semua field dari recipe object
        title:         recipe?.title         ?? null,
        category:      recipe?.category      ?? null,
        description:   recipe?.description   ?? null,
        image_url:     recipe?.image?.thumbnail ?? null,
        meta:          recipe?.meta          ?? null,
        ingredients:   this.buildUserIngredientsForResponse(recipe?.ingredients ?? []),
        steps:         (recipe?.steps ?? []).map((step: any) => ({ ...step, status: step.status ?? 'pending' })),
        flavour:       recipe?.flavour       ?? null,
        rating:        recipe?.rating        ?? null,
        cook_percentage: recipe?.cook_percentage ?? null,
        image_type:    recipe?.image?.thumbnail ? 'system' : 'ai',
        created_at:    userRecipe.created_at,
        progress_status: 'in_progress',
        is_bookmarked: !!userBookmark,
        bookmark_uuid: userBookmark?.bookmark_uuid ?? null,
      },
    }
    } catch (err: any) {
      console.error('[getDetail] error:', err.message, err.stack)
      throw err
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
    const masterIngredients = this.safeJsonParse(master.ingredients, []) as any[]
    const ingredientExists  = masterIngredients.some((ingredient: any) => ingredient.id === ingredientId)
    if (!ingredientExists) throw new NotFoundException('Bahan tidak ditemukan')

    const progress = await this.prisma.userCookSelfProgress.upsert({
      where:  { user_id_master_recipe_id: { user_id: userId, master_recipe_id: master.id } },
      create: { user_id: userId, master_recipe_id: master.id },
      update: {},
    })

    let list = this.safeJsonParse(progress.checked_ingredients, []) as string[]
    list     = checked ? [...new Set([...list, ingredientId])] : list.filter(id => id !== ingredientId)

    await this.prisma.userCookSelfProgress.update({
      where: { id: progress.id },
      data:  { checked_ingredients: JSON.stringify(list) },
    })

    return {
      message: 'Status bahan diupdate',
      data: {
        ingredient_id: ingredientId,
        checked,
        ingredients: this.buildMasterIngredientsForResponse(masterIngredients, list),
      },
    }
  }

  private async updateUserIngredient(userRecipe: any, ingredientId: string, checked: boolean) {
    const recipes      = this.safeJsonParse(userRecipe.recipes, []) as any[]
    const ingredients  = Array.isArray(recipes[0]?.ingredients) ? recipes[0].ingredients : []
    const ingredient   = ingredients.find((i: any) => i.id === ingredientId)
    if (!ingredient) throw new NotFoundException('Bahan tidak ditemukan')

    ingredient.checked = checked
    recipes[0].ingredients = this.buildUserIngredientsForResponse(ingredients)

    await this.prisma.cookSelfRecipe.update({
      where: { id: userRecipe.id },
      data:  { recipes: JSON.stringify(recipes) },
    })

    return {
      message: 'Status bahan diupdate',
      data: {
        ingredient_id: ingredientId,
        checked,
        ingredients: recipes[0].ingredients,
      },
    }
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

    let doneSteps = this.safeJsonParse(progress.done_steps, []) as number[]
    doneSteps     = status === 'done'
      ? [...new Set([...doneSteps, stepNumber])]
      : doneSteps.filter(n => n !== stepNumber)

    const totalSteps = (this.safeJsonParse(master.steps, []) as any[]).length
    const newStatus  = doneSteps.length === totalSteps ? 'completed' : 'in_progress'

    await this.prisma.userCookSelfProgress.update({
      where: { id: progress.id },
      data:  { done_steps: JSON.stringify(doneSteps), status: newStatus },
    })

    return {
      message: 'Status step diupdate',
      data: { step_number: stepNumber, status, progress_status: newStatus },
    }
  }

  private async updateUserStep(userRecipe: any, stepNumber: number, status: 'pending' | 'done') {
    const recipes = this.safeJsonParse(userRecipe.recipes, []) as any[]
    const step    = recipes[0]?.steps?.find((s: any) => s.step === stepNumber)
    if (step) step.status = status

    await this.prisma.cookSelfRecipe.update({
      where: { id: userRecipe.id },
      data:  { recipes: JSON.stringify(recipes) },
    })

    return { message: 'Status step diupdate', data: { step_number: stepNumber, status } }
  }

  // ==================== LIST CAMPUR (MASTER + USER) - RANDOM, TANPA PAGINATION ====================

  async getList(userId: number) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    // Ambil semua master & user recipe, termasuk yang sudah di-like user
    const [masterRecipes, userRecipes] = await Promise.all([
      this.prisma.masterCookSelfRecipe.findMany({
        where: { deleted_at: null },
      }),
      this.prisma.cookSelfRecipe.findMany({
        where: { user_id: userId },
      }),
    ])

    // Format — sama seperti sebelumnya, exclude ingredients/steps/flavour dari recipe
    const formattedMaster = masterRecipes.map((m: any) => {
      const { ingredients, steps, flavour, image_type: _it, ...recipeClean } = m
      return {
        recipe_uuid:     m.recipe_uuid,
        type:            'master',
        image_type:      m.image_url ? 'system' : 'ai',
        cook_percentage: tastePalette ? this.calcMatchScore({ flavour: m.flavour }, tastePalette) : 80,
        recipe:          recipeClean,
        created_at:      m.created_at,
      }
    })

    const formattedUser = userRecipes.map((r: any) => {
      const recipe = (this.safeJsonParse(r.recipes, []) as any[])[0]
      const { ingredients, steps, flavour, image_type: _it2, ...recipeClean } = recipe ?? {}
      return {
        recipe_uuid:     r.recipe_uuid,
        type:            'user',
        image_type:      recipe?.image?.thumbnail ? 'system' : 'ai',
        cook_percentage: tastePalette ? this.calcMatchScore(recipe, tastePalette) : null,
        recipe:          recipeClean,
        created_at:      r.created_at,
      }
    })

    // Gabung lalu Fisher-Yates shuffle, limit 10
    const pool = [...formattedMaster, ...formattedUser]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }

    const data = pool.slice(0, 10)

    return {
      message: 'List resep',
      data,
      meta: {
        total:        pool.length,
        total_master: formattedMaster.length,
        total_user:   formattedUser.length,
      },
    }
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

  private safeJsonParse(value: any, fallback: any = []): any {
    if (!value) return fallback
    if (typeof value !== 'string') return value // sudah object/array
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }

  private buildSubtitle(category: any): string | null {
    if (!category) return null
    if (typeof category === 'string') return category
    // Support berbagai format category object
    const parts = [
      category.main ?? category.type ?? category.cuisine,
      category.sub  ?? category.style,
      category.author,
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' • ') : null
  }

  private cleanTitle(raw: string): string {
    let title = raw.replace(/\s*[\(\-\u2013:,].*$/, '').trim()

    const descriptive = [
      'gurih','pedas','manis','segar','spesial','kaya','kenyal','ringan',
      'lembut','bening','tradisional','istimewa','kampung','rempah','nikmat',
      'lezat','creamy','crispy','original','bakar','rebus','goreng','tumis',
    ]
    const words = title.split(' ')
    const cutIdx = words.findIndex((w, i) => i >= 2 && descriptive.includes(w.toLowerCase()))
    if (cutIdx !== -1) title = words.slice(0, cutIdx).join(' ')

    return title || raw
  }

  private stripIngredients(ingredients: any[]) {
    return ingredients.map(({ checked, ...rest }) => rest)
  }

  private buildMasterIngredientsForResponse(ingredients: any[], checkedIngredientIds: string[] = []) {
    const normalized = ingredients.map((ingredient: any) => ({
      ...ingredient,
      checked: checkedIngredientIds.includes(ingredient.id),
    }))

    return this.sortIngredientsForDisplay(normalized)
  }

  private buildUserIngredientsForResponse(ingredients: any[]) {
    const normalized = ingredients.map((ingredient: any) => ({
      ...ingredient,
      checked: ingredient.checked ?? false,
    }))

    return this.sortIngredientsForDisplay(normalized)
  }

  private sortIngredientsForDisplay(ingredients: any[]) {
    return ingredients
      .map((ingredient: any, index: number) => ({ ingredient, index }))
      .sort((a, b) => {
        if (a.ingredient.checked === b.ingredient.checked) {
          return a.index - b.index
        }

        return Number(a.ingredient.checked) - Number(b.ingredient.checked)
      })
      .map(({ ingredient }) => ingredient)
  }

  private stripSteps(steps: any[]) {
    return steps.map(({ status, ...rest }) => rest)
  }

  private async buildVariationMessages(userId: number, count: number = 5): Promise<string[]> {
    const tastePalette = await this.prisma.tastePalette.findUnique({ where: { user_id: userId } })
    const tasteType = tastePalette
      ? (Array.isArray(tastePalette.taste_type)
          ? (tastePalette.taste_type as string[]).join(', ')
          : this.safeJsonParse(tastePalette.taste_type, 'rumahan') as string)
      : 'rumahan'

    const allVariations = [
      `Resep makanan utama (nasi/mie) yang ${tasteType}`,
      `Resep sup atau berkuah yang ${tasteType}`,
      `Resep tumisan sayur yang ${tasteType}`,
      `Resep lauk pauk (ayam/ikan/daging) yang ${tasteType}`,
      `Resep camilan atau jajanan rumahan yang ${tasteType}`,
      `Resep makanan berkuah khas daerah yang ${tasteType}`,
      `Resep gorengan atau makanan digoreng yang ${tasteType}`,
      `Resep makanan berbahan dasar tahu/tempe yang ${tasteType}`,
      `Resep makanan berbahan dasar seafood yang ${tasteType}`,
      `Resep makanan berbahan dasar telur yang ${tasteType}`,
    ]

    return Array.from({ length: count }, (_, i) => allVariations[i % allVariations.length])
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
