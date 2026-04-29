import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { RequestRecipeDto, QueryCookSelfDto } from './dto/cook-self.dto'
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
    const sessionId   = dto.session_id ?? `user-${userId}-${uuidv4()}`
  
    let allRecipes: any[] = []
  
    try {
      if (isFirstTime) {
        const variations = await this.buildVariationMessages(userId)
        this.logger.log(`Cook self first time for user ${userId}: 5 variations`)
  
        const responses = await Promise.all(
          variations.map((msg, i) =>
            axios.post(
              this.n8nUrl,
              { message: msg, sessionId: `${sessionId}-${i}` },
              { timeout: 60000 },
            )
          )
        )
  
        // Pasangkan message dengan response-nya
        responses.forEach((response, i) => {
          const data    = response.data
          const recipes = Array.isArray(data) ? data : [data]
          recipes.forEach(r => {
            allRecipes.push({ recipe: r, message: variations[i] })
          })
        })
      } else {
        const message = dto.message!.trim()
        this.logger.log(`Cook self request for user ${userId}: "${message}"`)
  
        const response = await axios.post(
          this.n8nUrl,
          { message, sessionId },
          { timeout: 60000 },
        )
  
        const data    = response.data
        const recipes = Array.isArray(data) ? data : [data]
        recipes.forEach(r => allRecipes.push({ recipe: r, message }))
      }
    } catch (error) {
      this.logger.error(`n8n request failed:`, error)
      throw new ServiceUnavailableException('Layanan resep sedang tidak tersedia, coba lagi nanti')
    }
  
    // Hitung match_score per resep
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
  
    // Simpan setiap resep sebagai record terpisah
    const savedRecipes = await Promise.all(
      allRecipes.map(({ recipe, message }) => {
        const enrichedRecipe = tastePalette
          ? {
              ...recipe,
              cook_percentage: recipe.cook_percentage ?? this.calculateMatchScore(recipe, tastePalette),
            }
          : recipe
  
        return this.prisma.cookSelfRecipe.create({
          data: {
            user_id:         userId,
            session_id:      sessionId,
            request_message: message,
            recipes:         [enrichedRecipe], // 1 resep per record
          },
        })
      })
    )
  
    return {
      message:    'Resep berhasil dibuat',
      session_id: sessionId,
      data: savedRecipes.map(s => ({
        recipe_uuid: s.recipe_uuid,
        recipe:      (s.recipes as any[])[0],
      })),
    }
  }

  async updateStepStatus(
    userId: number,
    recipeUuid: string,
    stepNumber: number,
    status: 'pending' | 'done',
  ) {
    const recipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!recipe) throw new NotFoundException('Resep tidak ditemukan')
  
    const recipes = recipe.recipes as any[]
  
    if (recipes[0]?.steps) {
      const step = recipes[0].steps.find((s: any) => s.step === stepNumber)
      if (step) step.status = status
    }
  
    await this.prisma.cookSelfRecipe.update({
      where: { id: recipe.id },
      data:  { recipes },
    })
  
    return { message: 'Status step berhasil diupdate', data: recipes[0] }
  }
  
  async updateIngredientChecked(
    userId: number,
    recipeUuid: string,
    ingredientId: string,
    checked: boolean,
  ) {
    const recipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })
    if (!recipe) throw new NotFoundException('Resep tidak ditemukan')
  
    const recipes = recipe.recipes as any[]
  
    if (recipes[0]?.ingredients) {
      const ingredient = recipes[0].ingredients.find((i: any) => i.id === ingredientId)
      if (ingredient) ingredient.checked = checked
    }
  
    await this.prisma.cookSelfRecipe.update({
      where: { id: recipe.id },
      data:  { recipes },
    })
  
    return { message: 'Status bahan berhasil diupdate', data: recipes[0] }
  }

  // ==================== GET HISTORY ====================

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
      message: 'Riwayat resep masak sendiri',
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async getOne(userId: number, recipeUuid: string) {
    const recipe = await this.prisma.cookSelfRecipe.findFirst({
      where: { recipe_uuid: recipeUuid, user_id: userId },
    })

    if (!recipe) throw new NotFoundException('Resep tidak ditemukan')

    return { message: 'Detail resep', data: recipe }
  }

  // ==================== HELPERS ====================

  private async buildMessageFromTastePalette(userId: number): Promise<string> {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    if (!tastePalette) return 'Rekomendasikan resep masakan rumahan yang mudah dibuat'

    const tasteType = Array.isArray(tastePalette.taste_type)
      ? (tastePalette.taste_type as string[]).join(', ')
      : tastePalette.taste_type

    const preferences: string[] = []
    if ((tastePalette.spicy as number) >= 7)     preferences.push('pedas')
    if ((tastePalette.savory as number) >= 7)     preferences.push('gurih')
    if ((tastePalette.bear_fruit as number) >= 7) preferences.push('berkuah')
    if ((tastePalette.sweet as number) >= 7)      preferences.push('manis')

    const prefText = preferences.length > 0
      ? `yang ${preferences.join(' dan ')}`
      : 'yang lezat dan mudah dibuat'

    return `Rekomendasikan resep masakan rumahan ${prefText}. Tipe selera saya: ${tasteType}.`
  }

  private calculateMatchScore(recipe: any, tastePalette: any): number {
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
      const diff     = Math.abs(dim.val - dim.rec)
      const dimScore = Math.max(0, (1 - diff / 10)) * 100
      score += dimScore * dim.weight
    }

    return Math.round(score)
  }

  private async buildVariationMessages(userId: number): Promise<string[]> {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
  
    const tasteType = tastePalette
      ? (Array.isArray(tastePalette.taste_type)
          ? (tastePalette.taste_type as string[]).join(', ')
          : tastePalette.taste_type)
      : 'rumahan'
  
    // Tipe makanan berbeda agar dapat variasi resep
    const variations = [
      `Resep makanan utama (nasi/mie) yang ${tasteType}`,
      `Resep sup atau berkuah yang ${tasteType}`,
      `Resep tumisan sayur yang ${tasteType}`,
      `Resep lauk pauk (ayam/ikan/daging) yang ${tasteType}`,
      `Resep camilan atau jajanan rumahan yang ${tasteType}`,
    ]
  
    return variations
  }
}