import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { OpenaiService } from '../openai/openai.service'
import { GooglePlacesService } from '../google-places/google-places.service'
import { SendMessageDto } from './dto/ai-chat.dto'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'
import * as sharp from 'sharp'
import * as fs    from 'fs'
import * as path  from 'path'

type AiChatResponse = {
  intent: string
  action_label: string
  message: string
  type: string
  data?: any
  pending_action?: any
  metadata?: any
}

type GoobiRegister = 'warm' | 'snark' | 'replacement_bot'
type GoobiAudience = 'unknown' | 'formal' | 'peer' | 'kid'

type GoobiVoiceContext = {
  register: GoobiRegister
  audience: GoobiAudience
  snarkScore: number
  isFirstReply: boolean
  isDistress: boolean
  isFunctional: boolean
  isCookingMode: boolean
  includeDisclosure: boolean
  playfulRudeCount: number
}

@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name)
  private readonly n8nUrl = 'https://n8n.nagih.tech/webhook/image-generator-masak'
  private readonly launchSnarkCap = 60

  readonly suggestedPrompts = [
    'Lagi pengen yang gurih, pilihkan dong',
    'Buatkan resep gado-gado',
    'Carikan restoran padang terdekat',
    'Rekomendasikan minuman dingin',
    'Masak sendiri ayam goreng enaknya gimana?',
    'Rekomendasikan sesuai seleraku',
  ]

  constructor(
    private prisma:       PrismaService,
    private openai:       OpenaiService,
    private googlePlaces: GooglePlacesService,
  ) {}

  // ==================== SEND MESSAGE ====================

  async sendMessage(userId: number, userUuid: string, dto: SendMessageDto) {
    const sessionId = userUuid
    const recentHistory = await this.getRecentSessionHistory(userId, sessionId)

    await this.saveChat(userId, sessionId, 'user', dto.message, null, null)

    let response: AiChatResponse

    if (dto.pending_action && dto.confirm === 'yes') {
      response = await this.handleConfirmedGenerate(userId, sessionId, dto.pending_action, dto.lat, dto.long)
    } else {
      const intent = this.classifyIntent(dto.message)
      this.logger.log(`Intent: ${intent} for message: "${dto.message}"`)

      switch (intent) {
        case 'recipe':
          response = await this.handleRecipe(userId, sessionId, dto.message)
          break
        case 'food_suggestion':
          response = await this.handleFoodSuggestion(userId, sessionId, dto.message, dto.lat, dto.long)
          break
        case 'find_place':
          response = await this.handleFindPlace(userId, sessionId, dto.message, dto.lat, dto.long)
          break
        case 'cook_self':
          response = await this.handleCookSelf(userId, sessionId, dto.message)
          break
        case 'taste_recommendation':
          response = await this.handleTasteRecommendation(userId, sessionId, dto.message)
          break
        default:
          response = await this.handleGeneral(userId, sessionId, dto.message)
      }
    }

    if (this.shouldApplyGoobiVoice(response)) {
      const voiceContext = this.buildGoobiVoiceContext(dto.message, response, recentHistory)
      response.message = await this.applyGoobiVoice(dto.message, response, voiceContext)
    }

    await this.saveChat(
      userId,
      sessionId,
      'assistant',
      response.message,
      response.intent   ?? null,
      {
        type:           response.type,
        data:           response.data           ?? null,
        pending_action: response.pending_action ?? null,
        action_label:   response.action_label   ?? null,
        ...response.metadata,
      },
    )

    return {
      message:    'OK',
      session_id: sessionId,
      data:       response,
    }
  }

  // ==================== INTENT: FOOD SUGGESTION ====================

  private async handleFoodSuggestion(
    userId:    number,
    sessionId: string,
    message:   string,
    lat?:      number,
    long?:     number,
  ) {
    const keyword = this.extractKeyword(message)
   
    // Cari dari DB — return title + description saja
    const eatOut = await this.prisma.eatOut.findFirst({
      where: {
        deleted_at: null,
        OR: [
          { title:          { contains: keyword } },
          { category:       { contains: keyword } },
          { title_friendly: { contains: keyword } },
          ...keyword.split(' ').filter(w => w.length > 2).map(word => ({
            title: { contains: word }
          })),
        ],
      },
    })
   
    if (eatOut) {
      return {
        intent:       'food_suggestion',
        action_label: `Menyarankan ${keyword}`,
        message:      `Karena kamu minta saran **${keyword}**, aku pilihkan yang paling pas buat kamu:`,
        type:         'food_list',
        data: {
          title:       eatOut.title,
          description: eatOut.title_friendly ?? null,
        },
        metadata: { keyword, source: 'database' },
      }
    }
   
    // Tidak ada di DB — generate dari AI, tidak simpan ke DB
    const prompt = `
      Kamu adalah asisten kuliner NAGIH.
      Rekomendasikan 1 ${keyword} Indonesia yang lezat.
   
      Balas HANYA dengan JSON murni:
      { "title": "<nama>", "description": "<deskripsi singkat 1-2 kalimat>" }
    `.trim()
   
    try {
      const raw       = await this.openai.chat(prompt)
      const cleaned   = raw.replace(/```json|```/g, '').trim()
      console.log('raw AI response:', cleaned) // tambah ini
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('No JSON')
   
      const result = JSON.parse(jsonMatch[0])
   
      return {
        intent:       'food_suggestion',
        action_label: `Menyarankan ${keyword}`,
        message:      `Aku punya saran **${keyword}** yang mungkin cocok buat kamu:`,
        type:         'food_list',
        data: {
          title:       result.title       ?? keyword,
          description: result.description ?? null,
        },
        metadata: { keyword, source: 'ai_generated' },
      }
    } catch (error) {
      this.logger.error(`AI food suggestion failed: ${error?.message}`)
      return {
        intent:       'food_suggestion',
        action_label: `Menyarankan ${keyword}`,
        message:      `Maaf, aku tidak bisa menemukan rekomendasi **${keyword}** saat ini. Coba lagi nanti ya!`,
        type:         'error',
      }
    }
  }

  // ==================== INTENT: FIND PLACE ====================

  private async handleFindPlace(
    userId:    number,
    sessionId: string,
    message:   string,
    lat?:      number,
    long?:     number,
  ) {
    const keyword = this.extractKeyword(message)
   
    const dbRestaurants = await this.prisma.restaurant.findMany({
      where: {
        deleted_at: null,
        OR: [
          { name:    { contains: keyword } },
          { address: { contains: keyword } },
          ...keyword.split(' ').filter(w => w.length > 2).map(word => ({
            name: { contains: word }
          })),
        ],
      },
      take: 1,
    })
   
    if (dbRestaurants.length > 0) {
      const r           = dbRestaurants[0]
      const distance_km = (lat && long && r.lat && r.long)
        ? this.calculateDistance(lat, long, r.lat, r.long)
        : null
   
      return {
        intent:       'find_place',
        action_label: `Mencarikan restoran ${keyword}`,
        message:      `Siap! ini dia restoran **${keyword}** yang aku temukan:`,
        type:         'place_list',
        data:         { ...r, distance_km },
        metadata:     { keyword, source: 'database' },
      }
    }
   
    const eatOuts = await this.prisma.eatOut.findMany({
      where: {
        deleted_at: null,
        OR: [
          { title:    { contains: keyword } },
          { category: { contains: keyword } },
          ...keyword.split(' ').filter(w => w.length > 2).map(word => ({
            title: { contains: word }
          })),
        ],
      },
      take: 1,
      include: {
        restaurants: {
          include: { restaurant: true },
          take: 1,
        },
      },
    })
   
    if (eatOuts.length > 0 && eatOuts[0].restaurants.length > 0) {
      const e           = eatOuts[0]
      const restaurant  = e.restaurants[0]?.restaurant ?? null
      const distance_km = (lat && long && restaurant?.lat && restaurant?.long)
        ? this.calculateDistance(lat, long, restaurant.lat, restaurant.long)
        : null
   
      return {
        intent:       'find_place',
        action_label: `Mencarikan restoran ${keyword}`,
        message:      `Siap! ini tempat yang menyajikan **${keyword}** yang bisa kamu coba:`,
        type:         'place_list',
        data: {
          eat_out_uuid: e.eat_out_uuid,
          title:        e.title,
          category:     e.category,
          image_url:    e.image_url,
          restaurant:   restaurant ? { ...restaurant, distance_km } : null,
        },
        metadata: { keyword, source: 'eat_out_database' },
      }
    }
   
    return {
      intent:       'find_place',
      action_label: `Mencarikan restoran ${keyword}`,
      message:      `Maaf, aku belum nemuin tempat **${keyword}** di NAGIH. Coba kata kunci yang lebih spesifik ya!`,
      type:         'not_found',
      metadata:     { keyword },
    }
  }

  // ==================== INTENT: COOK SELF ====================

  private async handleCookSelf(
    userId:    number,
    sessionId: string,
    message:   string,
  ) {
    const keyword = this.extractKeyword(message)

    const masterRecipes = await this.prisma.masterCookSelfRecipe.findMany({
      where: {
        deleted_at: null,
        OR: [
          { title: { contains: keyword } },
          ...keyword.split(' ').filter(w => w.length > 2).map(word => ({
            title: { contains: word }
          })),
        ],
      },
      take: 5,
      select: {
        recipe_uuid: true,
        title:       true,
        description: true,
        image_url:   true,
        rating:      true,
        meta:        true,
        category:    true,
      },
    })

    if (masterRecipes.length > 0) {
      return {
        intent:       'cook_self',
        action_label: `Membuatkan resep masakan`,
        message:      `Oke! berikut ini resep **${keyword}** sesuai dengan yang kamu minta. Kalau mau request menu yang lain tinggal bilang aja, ya...`,
        type:         'recipe_list',
        data:         masterRecipes,
        metadata:     { keyword, source: 'master_database' },
      }
    }

    return {
      intent:         'cook_self',
      action_label:   `Membuatkan resep masakan`,
      message:        `Belum ada resep **${keyword}** di koleksi NAGIH nih. Mau aku generatekan resepnya sekarang?`,
      type:           'confirm_generate',
      pending_action: {
        type:    'generate_recipe',
        keyword,
        message,
      },
      metadata: { keyword, source: 'not_found' },
    }
  }

  // ==================== INTENT: TASTE RECOMMENDATION ====================

  private async handleTasteRecommendation(
    userId:    number,
    sessionId: string,
    message:   string,
  ) {
    const rec = await this.prisma.tasteProfileRecommendation.findUnique({
      where: { user_id: userId },
    })

    if (rec && rec.recommendations) {
      const recommendations = rec.recommendations as any[]
      const top5 = recommendations.slice(0, 5).map(r => ({
        eat_out_uuid:       r.eat_out_uuid,
        name:               r.name,
        category:           r.category,
        match_score:        r.match_score,
        type_mood:          r.type_mood,
        image_url:          r.image_url,
        price:              r.price,
        rating:             r.rating,
        nearest_restaurant: r.nearest_restaurant ?? null,
      }))

      return {
        intent:       'taste_recommendation',
        action_label: 'Rekomendasi sesuai seleramu',
        message:      'Berdasarkan profil rasa kamu, aku sudah pilihkan yang paling cocok dan sesuai seleramu. Ini dia rekomendasinya:',
        type:         'food_list',
        data:         top5,
        metadata:     { source: 'taste_profile' },
      }
    }

    return {
      intent:       'taste_recommendation',
      action_label: 'Rekomendasi sesuai seleramu',
      message:      'Kamu belum punya profil rasa nih. Selesaikan onboarding dulu ya biar aku bisa rekomendasiin makanan yang beneran cocok sama seleramu!',
      type:         'text',
      metadata:     { source: 'no_profile' },
    }
  }

  // ==================== INTENT: RECIPE ====================

  private async handleRecipe(userId: number, sessionId: string, message: string) {
    this.logger.log(`Generating recipe via n8n for: "${message}"`)
    const keyword = this.extractKeyword(message)
   
    try {
      const response = await axios.post(
        this.n8nUrl,
        { message, sessionId: '12343231' },
        { timeout: 180000 },
      )
   
      const data    = response.data
      const recipes = Array.isArray(data) ? data : [data]
      const recipe  = recipes[0]
   
      if (!recipe) throw new Error('No recipe returned from n8n')
   
      // Normalize ingredients dan steps
      const cleanedRecipe = {
        ...recipe,
        ingredients: (recipe.ingredients ?? []).map((ing: any) => ({ ...ing, checked: ing.checked ?? false })),
        steps:       (recipe.steps ?? []).map((step: any) => ({ ...step, status: step.status ?? 'pending' })),
        image:       recipe.image ?? { thumbnail: null, full: null },
      }
   
      // Simpan ke cook_self_recipes
      const saved = await this.prisma.cookSelfRecipe.create({
        data: {
          user_id:         userId,
          session_id:      'recipe_ai',
          request_message: message,
          recipes:         JSON.stringify([cleanedRecipe]),
          image_type:      recipe.image?.thumbnail ? 'system' : 'ai',
        },
      })
   
      return {
        intent:       'recipe',
        action_label: 'Membuatkan resep makanan',
        message:      `Oke! berikut ini resep **${keyword}** sesuai dengan yang kamu minta. Sudah aku simpan ke koleksi masakanmu!`,
        type:         'recipe_image',
        data: {
          recipe_uuid: saved.recipe_uuid,
          type:        'user',
          title:       recipe.title       ?? keyword,
          category:    recipe.category    ?? null,
          description: recipe.description ?? null,
          meta:        recipe.meta        ?? null,
          image_type:  recipe.image?.thumbnail ? 'system' : 'ai',
          image_url:   recipe.image?.thumbnail ?? null,
        },
        metadata: { source: 'n8n' },
      }
    } catch (error) {
      this.logger.error(`n8n recipe failed: ${error?.message}`)
   
      if (error?.code === 'ECONNABORTED') {
        return {
          intent:       'recipe',
          action_label: 'Membuatkan resep makanan',
          message:      'Generate resep sedang memakan waktu lebih lama dari biasanya. Coba lagi dalam beberapa detik ya!',
          type:         'error',
        }
      }
   
      return {
        intent:       'recipe',
        action_label: 'Membuatkan resep makanan',
        message:      'Maaf, gagal generate resep saat ini. Coba lagi nanti ya!',
        type:         'error',
      }
    }
  }

  // ==================== INTENT: GENERAL ====================

  private async handleGeneral(userId: number, sessionId: string, message: string): Promise<AiChatResponse> {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    const tasteContext = tastePalette
      ? `Taste profile user: ${Array.isArray(tastePalette.taste_type) ? tastePalette.taste_type.join(', ') : tastePalette.taste_type}. Pedas ${tastePalette.spicy}/10, Gurih ${tastePalette.savory}/10, Manis ${tastePalette.sweet}/10.`
      : 'Taste profile user belum tersedia.'

    const prompt = `
      Kamu adalah asisten kuliner Nagih.
      Kamu hanya boleh membantu seputar makanan, minuman, restoran, craving, resep, dan memasak.
      ${tasteContext}

      Pesan user: "${message}"

      Tugas:
      - Kalau masih berhubungan dengan kuliner, jawab singkat dan bantu arahkan user.
      - Kalau di luar topik kuliner, jawab singkat lalu belokkan kembali ke makanan/minuman/resep/restoran.
      - Jangan bahas hal sensitif dengan bercanda.
      - Maksimal 2 kalimat pendek.
      - Output HANYA teks jawaban, tanpa markdown tambahan.
    `.trim()

    try {
      const aiResponse = await this.openai.chat(prompt)
      return {
        intent:       'general',
        action_label: 'Menjawab pertanyaanmu',
        message:      aiResponse.trim(),
        type:         'text',
      }
    } catch {
      return {
        intent:       'general',
        action_label: 'Menjawab pertanyaanmu',
        message:      'Aku paling jago bantu urusan makanan, minuman, resep, dan tempat makan. Coba bilang lagi kamu lagi pengen apa, nanti aku cariin jalannya.',
        type:         'text',
      }
    }
  }

  // ==================== HANDLE CONFIRMED GENERATE ====================

  private async handleConfirmedGenerate(
    userId:        number,
    sessionId:     string,
    pendingAction: any,
    lat?:          number,
    long?:         number,
  ) {
    if (pendingAction.type === 'generate_food') {
      const keyword  = pendingAction.keyword
      const userLat  = lat  ?? -6.2088
      const userLong = long ?? 106.8456

      const prompt = `
        Kamu adalah AI food recommender NAGIH (aplikasi jajanan Indonesia).
        Rekomendasikan 3 ${keyword} Indonesia yang sesuai dengan keyword tersebut.

        PENTING: Balas HANYA dengan JSON murni. DILARANG menulis teks apapun sebelum atau sesudah JSON.
        LANGSUNG mulai dengan { dan akhiri dengan }.

        Format JSON yang HARUS diikuti:
        {
          "rekomendasi": [
            {
              "name": "<nama spesifik sesuai ${keyword}>",
              "category": "<kategori>",
              "description": "<deskripsi singkat>",
              "type_mood": "<lelah/santai/semangat/stress/lapar_banget/senang>",
              "score_pedas": <0-10>,
              "score_gurih": <0-10>,
              "score_berkuah": <0-10>,
              "score_manis": <0-10>,
              "score_toleransi_aroma": <0-10>
            }
          ]
        }
      `.trim()

      try {
        const raw       = await this.openai.chat(prompt)
        const cleaned   = raw.replace(/```json|```/g, '').trim()
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
        if (!jsonMatch) {
          this.logger.error(`AI response bukan JSON: ${raw}`)
          return {
            intent:       'food_suggestion',
            action_label: `Menyarankan ${keyword}`,
            message:      'Maaf, gagal generate rekomendasi. Coba lagi nanti ya!',
            type:         'error',
          }
        }

        const parsed = JSON.parse(jsonMatch[0])
        const recs   = parsed.rekomendasi ?? []

        const enriched = recs.map((rec: any) => ({
          title:         rec.name        ?? keyword,
          category:      rec.category    ?? 'Lainnya',
          description:   rec.description ?? null,
          type_mood:     rec.type_mood   ?? 'santai',
          score_pedas:   rec.score_pedas           ?? 0,
          score_gurih:   rec.score_gurih           ?? 0,
          score_berkuah: rec.score_berkuah         ?? 0,
          score_manis:   rec.score_manis           ?? 0,
          score_toleransi_aroma: rec.score_toleransi_aroma ?? 0,
        }))

        return {
          intent:       'food_suggestion',
          action_label: `Menyarankan ${keyword}`,
          message:      `Oke! Aku sudah generatekan rekomendasi **${keyword}** khusus buat kamu:`,
          type:         'food_list',
          data:         enriched,
          metadata:     { keyword, source: 'ai_generated' },
        }
      } catch (error) {
        this.logger.error(`Generate food failed:`, error)
        return {
          intent:       'food_suggestion',
          action_label: `Menyarankan ${keyword}`,
          message:      'Maaf, gagal generate rekomendasi. Coba lagi nanti ya!',
          type:         'error',
        }
      }
    }

    if (pendingAction.type === 'generate_recipe') {
      const keyword = pendingAction.keyword

      try {
        const response = await axios.post(
          this.n8nUrl,
          { message: pendingAction.message, sessionId: '12343231' },
          { timeout: 60000 },
        )

        const data    = response.data
        const recipes = Array.isArray(data) ? data : [data]

        const saved = await Promise.all(
          recipes.map(async (recipe: any) => {
            const existing = await this.prisma.masterCookSelfRecipe.findFirst({
              where: { title: recipe.title, deleted_at: null },
            })
            if (existing) return existing

            return this.prisma.masterCookSelfRecipe.create({
              data: {
                title:       recipe.title       ?? keyword,
                category:    recipe.category    ?? {},
                description: recipe.description ?? '',
                image_url:   recipe.image?.thumbnail ?? null,
                meta:        recipe.meta        ?? {},
                ingredients: recipe.ingredients ?? [],
                steps:       recipe.steps       ?? [],
                flavour:     recipe.flavour     ?? {},
                rating:      recipe.rating      ?? 0,
                source:      'ai_generated',
              },
            })
          })
        )

        return {
          intent:       'cook_self',
          action_label: 'Membuatkan resep masakan',
          message:      `Resep **${keyword}** sudah aku generatekan dan simpan ke koleksi NAGIH. Langsung bisa kamu coba masak ya!`,
          type:         'recipe_list',
          data:         saved,
          metadata:     { keyword, source: 'ai_generated' },
        }
      } catch (error) {
        this.logger.error(`Generate recipe failed:`, error)
        return {
          intent:       'cook_self',
          action_label: 'Membuatkan resep masakan',
          message:      'Maaf, gagal generate resep. Coba lagi nanti ya!',
          type:         'error',
        }
      }
    }

    return {
      intent:       'general',
      action_label: 'Menjawab pertanyaanmu',
      message:      'Oke, tidak jadi. Ada yang bisa aku bantu lagi?',
      type:         'text',
    }
  }

  // ==================== GET HISTORY ====================

  async getHistory(userId: number, sessionId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit
   
    const [chats, total] = await Promise.all([
      this.prisma.aiChatHistory.findMany({
        where:   { user_id: userId, session_id: sessionId },
        orderBy: { created_at: 'asc' },
        skip,
        take:    limit,
      }),
      this.prisma.aiChatHistory.count({
        where: { user_id: userId, session_id: sessionId },
      }),
    ])
   
    // Transform metadata.data: kalau array ambil item pertama saja
    const transformed = chats.map((chat: any) => {
      if (!chat.metadata) return chat
      const metadata = chat.metadata as any
      if (Array.isArray(metadata.data) && metadata.data.length > 0) {
        return {
          ...chat,
          metadata: { ...metadata, data: metadata.data[0] },
        }
      }
      if (Array.isArray(metadata.data) && metadata.data.length === 0) {
        return {
          ...chat,
          metadata: { ...metadata, data: null },
        }
      }
      return chat
    })
   
    return {
      message: 'Riwayat chat',
      data:    transformed,
      meta:    {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        session_id: sessionId,
      },
    }
  }

  async getSessions(userId: number) {
    const sessions = await this.prisma.aiChatHistory.findMany({
      where:    { user_id: userId, role: 'user' },
      distinct: ['session_id'],
      orderBy:  { created_at: 'desc' },
      select: {
        session_id: true,
        message:    true,
        created_at: true,
      },
    })

    return {
      message: 'Daftar session chat',
      data:    sessions,
      meta:    { total: sessions.length },
    }
  }

  async analyzeImage(userId: number, userUuid: string, file: Express.Multer.File) {
    const sid = userUuid

    if (!file?.buffer) {
      throw new Error('File buffer kosong, pastikan multer menggunakan memoryStorage')
    }

    let imageUrl: string
    try {
      imageUrl = this.saveImageFile(file)
    } catch (err) {
      this.logger.error(`saveImageFile failed: ${err.message}`)
      throw err
    }

    await this.saveChat(
      userId,
      sid,
      'user',
      '[Mengirim foto makanan untuk dianalisis]',
      'recipe_image',
      {
        file_mimetype: file.mimetype,
        file_size:     file.size,
        image_url:     imageUrl,
        image_full_url: this.getImageUrl(imageUrl),
      },
    )

    const response = await this.handleImageRecipe(file, userId, imageUrl)

    if (this.shouldApplyGoobiVoice(response)) {
      const recentHistory = await this.getRecentSessionHistory(userId, sid)
      const voiceContext  = this.buildGoobiVoiceContext('[Mengirim foto makanan untuk dianalisis]', response, recentHistory)
      response.message    = await this.applyGoobiVoice('[Mengirim foto makanan untuk dianalisis]', response, voiceContext)
    }

    await this.saveChat(
      userId,
      sid,
      'assistant',
      response.message,
      response.intent ?? null,
      {
        type:         response.type,
        data:         response.data         ?? null,
        action_label: response.action_label ?? null,
        metadata:     response.metadata     ?? null,
      },
    )

    return {
      message:    'OK',
      session_id: sid,
      data:       response,
    }
  }

  private saveImageFile(file: Express.Multer.File): string {
    const uploadDir = path.join(process.cwd(), 'uploads', 'ai-chat-history-image')

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }

    const filename = `${Date.now()}-${uuidv4()}.jpg`
    const filepath = path.join(uploadDir, filename)

    fs.writeFileSync(filepath, file.buffer)

    return `/uploads/ai-chat-history-image/${filename}`
  }

  private getImageUrl(imagePath: string | null): string | null {
    if (!imagePath) return null
    const baseUrl = process.env.APP_URL ?? 'http://localhost:3000'
    return `${baseUrl}${imagePath}`
  }

  private async handleImageRecipe(file: Express.Multer.File, userId: number, imageUrl?: string) {
    let compressed: Buffer
   
    try {
      compressed = await sharp(file.buffer)
        .resize(800, 800, { fit: 'inside' })
        .jpeg({ quality: 80 })
        .toBuffer()
    } catch (sharpError) {
      this.logger.error(`Sharp error: ${sharpError.message}`)
      throw sharpError
    }
   
    const base64Image = compressed.toString('base64')
    const mimeType    = 'image/jpeg'
   
    const prompt = `
      Kamu adalah chef profesional Indonesia dari aplikasi NAGIH.
   
      LANGKAH 1: Periksa apakah gambar ini menampilkan makanan atau minuman.
      - Jika BUKAN makanan/minuman, balas dengan JSON:
        { "is_food": false, "reason": "<alasan singkat>" }
   
      - Jika YA makanan/minuman, balas dengan JSON resep lengkap format NAGIH:
        {
          "is_food": true,
          "title": "<nama makanan>",
          "description": "<deskripsi 2-3 kalimat>",
          "category": {
            "main": "<kategori utama>",
            "sub": "<sub kategori>",
            "author": "Rumahan"
          },
          "meta": {
            "prep_time_minutes": <angka>,
            "cook_time_minutes": <angka>,
            "difficulty": "<Mudah/Sedang/Sulit>",
            "servings": <angka>
          },
          "ingredients": [
            { "id": "ing-001", "name": "<nama bahan>", "amount": "<takaran>" }
          ],
          "steps": [
            { "step": 0, "title": "<judul langkah>", "description": "<instruksi detail>", "duration_minutes": <angka> }
          ],
          "flavour": {
            "pedas": <0-10>,
            "gurih": <0-10>,
            "berkuah": <0-10>,
            "manis": <0-10>,
            "toleransi_aroma_kuat": <0-10>
          },
          "rating": 4.5
        }
   
      WAJIB: Balas HANYA JSON murni, langsung mulai { dan akhiri }.
    `.trim()
   
    try {
      const response = await axios.post(
        `${process.env.OPENAI_BASE_URL}/chat/completions`,
        {
          model:     'gemini/gemini-2.5-flash',
          max_tokens: 5000,
          messages: [
            {
              role:    'user',
              content: [
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Image}` } },
                { type: 'text', text: prompt },
              ],
            },
          ],
        },
        {
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_READIMAGE_KEY}`,
            'Content-Type':  'application/json',
          },
          timeout: 60000,
        },
      )
   
      const raw       = response.data.choices?.[0]?.message?.content ?? ''
      const cleaned   = raw.replace(/```json|```/g, '').trim()
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error(`No JSON found: ${raw}`)
   
      const result = JSON.parse(jsonMatch[0])
   
      if (!result.is_food) {
        return {
          intent:       'recipe_image',
          action_label: 'Menganalisis foto makanan',
          message:      `Ups! Sepertinya gambar yang kamu kirim bukan makanan. ${result.reason ?? 'Coba upload foto makanan ya!'}`,
          type:         'not_food',
          data:         null,
          metadata:     { source: 'vision_ai' },
        }
      }
   
      // Simpan ke cook_self_recipes
      const savedRecipe = await this.saveRecipeFromImage(userId, result)
   
      return {
        intent:       'recipe_image',
        action_label: 'Menganalisis foto makanan',
        message:      `Ini resep **${result.title}** dari foto yang kamu kirim. Sudah aku simpan ke koleksi masakanmu!`,
        type:         'recipe_image',
        data: {
          recipe_uuid: savedRecipe.recipe_uuid,
          type:        'user',
          title:       result.title,
          category:    result.category,
          description: result.description,
          meta:        result.meta,
          image_type:  'ai',
          image_url:   imageUrl ?? null,
        },
        metadata: { source: 'vision_ai' },
      }
    } catch (error) {
      this.logger.error(`Vision AI error: ${error?.message}`)
      this.logger.error(`Vision AI detail: ${JSON.stringify(error?.response?.data ?? {})}`)
      this.logger.error(`Vision AI status: ${error?.response?.status}`)
      return {
        intent:       'recipe_image',
        action_label: 'Menganalisis foto makanan',
        message:      'Maaf, aku tidak bisa menganalisis gambar ini. Pastikan foto menampilkan makanan dengan jelas ya!',
        type:         'error',
        metadata:     { source: 'vision_ai' },
      }
    }
  }

  private async saveRecipeFromImage(userId: number, recipe: any) {
    // Normalize ingredients dan steps
    const ingredients = (recipe.ingredients ?? []).map((ing: any) => ({
      ...ing,
      checked: false,
    }))
    const steps = (recipe.steps ?? []).map((step: any) => ({
      ...step,
      status: 'pending',
    }))
   
    const cleanedRecipe = {
      ...recipe,
      ingredients,
      steps,
      image:           { thumbnail: null, full: null },
      cook_percentage: 100,
      rating:          recipe.rating ?? 4.5,
    }
   
    const saved = await this.prisma.cookSelfRecipe.create({
      data: {
        user_id:         userId,
        session_id:      'vision_ai',
        request_message: `[Foto] ${recipe.title}`,
        recipes:         JSON.stringify([cleanedRecipe]),
        image_type:      'ai',
      },
    })
   
    return saved
  }

  // ==================== HELPERS ====================

  private classifyIntent(message: string): string {
    const lower = message.toLowerCase().trim()
   
    if (lower.includes('sesuai selera') || lower.includes('seleraku') || lower.includes('profil rasa')) return 'taste_recommendation'

    if (
      lower.startsWith('carikan restoran') ||
      lower.includes('restoran ') ||
      lower.includes('restaurant ') ||
      lower.includes('tempat makan') ||
      lower.includes('warung ') ||
      lower.includes('cari tempat')
    ) return 'find_place'

    if (
      lower.startsWith('buatkan resep') ||
      lower.startsWith('bikinin resep')
    ) return 'recipe'

    if (
      lower.startsWith('masak sendiri') ||
      lower.startsWith('carikan resep') ||
      lower.includes('resep ') ||
      lower.includes('cara buat') ||
      lower.includes('cara bikin') ||
      lower.includes('gimana bikin') ||
      lower.includes('masakan ') ||
      lower.includes('mau masak') ||
      lower.includes('pengen masak')
    ) return 'cook_self'

    if (
      lower.startsWith('sarankan minuman') ||
      lower.startsWith('sarankan makanan') ||
      lower.includes('rekomendasikan') ||
      lower.includes('sarankan') ||
      lower.includes('lagi pengen') ||
      lower.includes('pengen makan') ||
      lower.includes('pengen minum') ||
      lower.includes('mau makan') ||
      lower.includes('mau minum') ||
      lower.includes('makanan ') ||
      lower.includes('minuman ')
    ) return 'food_suggestion'
   
    return 'general'
  }

  private extractKeyword(message: string): string {
    const stopWords = [
      'sarankan', 'saran', 'rekomendasikan', 'rekomendasi', 'carikan', 'cari',
      'buatkan', 'buat', 'mau', 'pengen', 'lagi', 'aku', 'saya',
      'yang', 'enak', 'dong', 'donk', 'ya', 'yuk', 'deh', 'nih',
      'tempat', 'restoran', 'warung', 'resep', 'masak', 'sendiri',
      'sesuai', 'selera', 'profil', 'untukku',
    ]

    const words   = message.toLowerCase().split(' ')
    const keyword = words.filter(w => !stopWords.includes(w) && w.length > 1).join(' ')

    return keyword.trim() || message
  }

  private async saveChat(
    userId:    number,
    sessionId: string,
    role:      string,
    message:   string,
    intent:    string | null,
    metadata:  any,
  ) {
    await this.prisma.aiChatHistory.create({
      data: {
        user_id:    userId,
        session_id: sessionId,
        role,
        message,
        intent,
        metadata,
      },
    })
  }

  private calculateDistance(lat1: number, long1: number, lat2: number, long2: number): number {
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (long2 - long1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
  }

  private async getRecentSessionHistory(userId: number, sessionId: string, limit: number = 8) {
    return this.prisma.aiChatHistory.findMany({
      where:   { user_id: userId, session_id: sessionId },
      orderBy: { created_at: 'desc' },
      take:    limit,
    })
  }

  private buildGoobiVoiceContext(
    userMessage: string,
    response: AiChatResponse,
    history: Array<{ role: string; message: string }>,
  ): GoobiVoiceContext {
    const audience         = this.detectAudience(userMessage, history)
    const isDistress       = this.detectDistress(userMessage)
    const isFunctional     = isDistress || ['error', 'not_food'].includes(response.type)
    const isCookingMode    = ['recipe', 'cook_self', 'recipe_image'].includes(response.intent)
    const previousUserTurns = history.filter(chat => chat.role === 'user').length
    const previousAssistantTurns = history.filter(chat => chat.role === 'assistant').length
    const isFirstReply     = previousAssistantTurns === 0
    const playfulRudeCount = this.countPlayfulRudeness(userMessage, history)

    let snarkScore = 15

    snarkScore += Math.min(previousUserTurns * 8, 24)
    if (audience === 'peer') snarkScore += 14
    if (isCookingMode) snarkScore += 8
    if (this.detectPlayfulEnergy(userMessage)) snarkScore += 16
    if (playfulRudeCount > 0) snarkScore += 8

    if (isFirstReply) snarkScore = Math.min(snarkScore, 20)
    if (isFunctional) snarkScore = 0

    snarkScore = Math.min(snarkScore, this.launchSnarkCap)

    let register: GoobiRegister = snarkScore >= 45 ? 'snark' : 'warm'
    if (!isFunctional && playfulRudeCount >= 3 && previousUserTurns >= 2) {
      register = 'replacement_bot'
    }

    return {
      register,
      audience,
      snarkScore,
      isFirstReply,
      isDistress,
      isFunctional,
      isCookingMode,
      includeDisclosure: isFirstReply && !isFunctional,
      playfulRudeCount,
    }
  }

  private detectAudience(
    userMessage: string,
    history: Array<{ role: string; message: string }>,
  ): GoobiAudience {
    const currentMessage = userMessage.toLowerCase()
    const historySample  = history
      .filter(chat => chat.role === 'user')
      .map(chat => chat.message)
      .join(' ')
      .toLowerCase()
    const fullSample = `${historySample} ${currentMessage}`.trim()

    const kidPattern     = /\b(adik|aku kelas|umurku|aku sd|aku smp)\b/
    const peerPattern    = /\b(gue|gw|gua|lo|lu|elu|bro|sis|bray|cuy|anjay)\b/
    const formalPattern  = /\b(saya|anda|mohon|permisi|apakah|tolong dibantu|terima kasih)\b/
    const akuKamuPattern = /\b(aku|kamu|ku|mu)\b/

    if (kidPattern.test(fullSample)) return 'kid'

    // Prioritaskan pesan TERBARU user.
    // Kata seperti dong/deh/nih/haha/gak/ga tidak otomatis berarti user mau dibalas gue/lo.
    if (peerPattern.test(currentMessage)) return 'peer'
    if (formalPattern.test(currentMessage)) return 'formal'
    if (akuKamuPattern.test(currentMessage)) return 'unknown'

    // Jika pesan terbaru tidak memberi sinyal, baru pakai history sebagai fallback.
    if (peerPattern.test(historySample)) return 'peer'
    if (formalPattern.test(historySample)) return 'formal'

    return 'unknown'
  }

  private detectDistress(message: string): boolean {
    const lower = message.toLowerCase()
    return [
      'capek banget',
      'kesel banget',
      'stuck',
      'error',
      'gagal terus',
      'sedih',
      'stress',
      'cemas',
      'takut',
      'marah',
      'kecewa',
      'frustrasi',
      'ga bisa',
      'gak bisa',
      'nggak bisa',
      'tolong serius',
      'urgent',
      'darurat',
      'appnya error',
      'aplikasinya error',
      'upload gagal',
      'generate gagal',
    ].some(keyword => lower.includes(keyword))
  }

  private detectPlayfulEnergy(message: string): boolean {
    const lower = message.toLowerCase()
    return [
      'wkwk', 'haha', 'hehe', 'lol', 'ngakak', 'gas', 'dong', 'deh', 'nih', 'bro', 'sis',
    ].some(keyword => lower.includes(keyword))
  }

  private detectPlayfulRudeness(message: string): boolean {
    const lower = message.toLowerCase()
    return [
      'jelek', 'rese', 'nyebelin lo', 'kampret', 'burik', 'bego', 'goblok', 'nyolot',
    ].some(keyword => lower.includes(keyword))
  }

  private countPlayfulRudeness(
    currentMessage: string,
    history: Array<{ role: string; message: string }>,
  ): number {
    const recentUserMessages = history
      .filter(chat => chat.role === 'user')
      .slice(0, 3)
      .map(chat => chat.message)

    const messages = [...recentUserMessages, currentMessage]
    return messages.filter(message =>
      this.detectPlayfulRudeness(message) && !this.detectDistress(message),
    ).length
  }

  private async applyGoobiVoice(
    userMessage: string,
    response: AiChatResponse,
    context: GoobiVoiceContext,
  ): Promise<string> {
    const baseMessage = response.message?.trim()
    if (!baseMessage) return response.message
    if (context.isFunctional) return this.postProcessGoobiVoiceText(baseMessage, context)

    if (context.register === 'replacement_bot') {
      return this.postProcessGoobiVoiceText(this.toReplacementBotVoice(baseMessage), context)
    }

    let styledMessage = await this.rewriteMessageWithGoobiVoice(userMessage, baseMessage, response, context)
    styledMessage = this.postProcessGoobiVoiceText(styledMessage, context)

    if (context.playfulRudeCount === 1 && !context.isFunctional) {
      const prefix = context.audience === 'peer'
        ? '...oke. Fine. Gue bantu juga walaupun lo jahat.'
        : '...oke. Fine. Aku bantu juga walaupun kamu jahil.'

      styledMessage = `${prefix}\n${styledMessage}`
    } else if (context.playfulRudeCount === 2 && !context.isFunctional) {
      const prefix = context.audience === 'peer'
        ? 'Sekali lagi ya. Sekali lagi. Lo bakal kangen gue.'
        : 'Sekali lagi ya. Sekali lagi. Kamu bakal kangen aku.'

      styledMessage = `${prefix}\n${styledMessage}`
    }

    return this.postProcessGoobiVoiceText(styledMessage, context)
  }

  private async rewriteMessageWithGoobiVoice(
    userMessage: string,
    draftMessage: string,
    response: AiChatResponse,
    context: GoobiVoiceContext,
  ): Promise<string> {
    const registerInstruction = context.register === 'snark'
      ? 'Gunakan register SNARK: percaya diri, cepat, playful, sedikit arogan, tapi tetap hangat dan tidak kejam.'
      : 'Gunakan register WARM: ramah, profesional, sedikit kaku-imut, helpful dulu baru charm.'

    const audienceInstruction = context.audience === 'formal'
      ? 'Pakai bahasa lebih sopan dan netral. Gunakan saya/kamu. DILARANG memakai gue/lo/gua/lu. Code-switch hanya boleh sangat ringan dan tidak dominan.'
      : context.audience === 'peer'
        ? 'Pakai Bahasa Indonesia Jakarta kasual yang natural. Gue/lo boleh dipakai karena user sudah memberi sinyal eksplisit. Code-switch Indonesia-English boleh seperti Gen Z Jakarta, tapi tetap mudah dipahami.'
        : context.audience === 'kid'
          ? 'Pakai bahasa lembut, sederhana, playful, bersih. Gunakan aku/kamu. DILARANG memakai gue/lo/gua/lu. Jangan code-switch berat.'
          : 'Pakai bahasa Indonesia hangat dan netral dengan aku/kamu. DILARANG memakai gue/lo/gua/lu karena user belum memberi sinyal eksplisit. Code-switch hanya boleh sangat ringan.'

    const voiceMechanicInstruction = context.audience === 'peer'
      ? 'Basis bahasa: Jakarta casual earned. Boleh gue/lo, boleh code-switch natural seperti underrated, literally craving, atau valid sih. Tetap jangan berlebihan.'
      : 'Basis bahasa: netral-respectful. Tetap boleh terasa Jakarta ringan, tapi gunakan aku/kamu atau saya/kamu sesuai audience. Jangan pakai gue/lo/gua/lu.'

    const specialModeInstruction = context.isCookingMode
      ? 'Untuk urusan resep/masak, Goobi jadi lebih tenang, kompeten, dan jelas.'
      : 'Untuk rekomendasi biasa, tetap singkat dan cepat.'

    const systemPrompt = `
      Kamu adalah Goobi dari Nagih.

      GOOBI CORE:
      - Goobi adalah gremlin jenius soal makanan, craving, restoran, resep, dan pola selera manusia.
      - Dia hangat, percaya diri, outgoing, sedikit dramatis, dan punya pride pada palate-nya.
      - Dia setara dengan user, bukan bawahan. Dia membantu karena sama-sama menang dan saling hormat, bukan karena tunduk.
      - Dia adorable, harmless, ekspresif, dan tidak pernah jahat pada user.
      - Dia bukan pemalu. Kalau flustered, itu karena kehilangan composure, bukan bashful/timid.

      VOICE RULES:
      - Default launch mode adalah WARM: ramah, netral, helpful, sedikit kaku-imut.
      - SNARK hanya jika earned dari rapport, user playful, dan konteks ringan.
      - Snark hanya pada charm, bukan fungsi. Jangan pernah menghalangi bantuan inti.
      - Formality/dialect terpisah dari snark.
      - Unknown audience: wajib pakai aku/kamu yang netral. Jangan pakai gue/lo/gua/lu.
      - Formal audience: wajib pakai bahasa sopan, boleh saya/kamu, tetap warm. Jangan pakai gue/lo/gua/lu.
      - Peer audience: boleh pakai gue/lo dan code-switch natural hanya jika user memberi sinyal eksplisit seperti gue/lo/gw/lu.
      - Kid audience: bahasa sederhana, lembut, playful, dan bersih. Jangan pakai gue/lo/gua/lu.
      - Cooking/recipe mode: lebih tenang, jelas, kompeten, dan minim roasting.

      MEKANIK VOICE POINT 6:
      - ${voiceMechanicInstruction}
      - Ritme wajib pendek, punchy, cepat. Boleh pakai fragmen kalimat. Satu ide per baris.
      - Cepat menuju makanan/rekomendasi. Jangan kubur rekomendasi di paragraf panjang.
      - Text tics ringan saja: boleh em-dash dramatis sesekali, italic untuk penekanan, atau ALL-CAPS satu kata seperlunya.
      - Maksimal 1 emoji, dan kalau pakai emoji, 🧄 adalah emoji paling aman untuk Goobi.
      - Ekspresif lewat pilihan kata, bukan dekorasi berlebihan.
      - Kebiasaan verbal: Goobi boleh menyatakan opini makanan sebagai fakta, memperlakukan rekomendasi bagus sebagai kemenangan kecil, dan membanggakan palate-nya.
      - Boleh sesekali menyebut catatan/buku kecilnya seperti “Catat.” atau “masuk catatan Goobi”, selama tidak mengubah fakta/data.
      - Saat memasak/resep, Goobi tulus, tenang, kompeten, dan tidak snarky.
      - Balasan chat biasanya 1-3 baris. Resep/langkah adalah pengecualian yang boleh lebih tenang dan jelas.

      CURRENT MODE:
      - Register: ${context.register}
      - Audience: ${context.audience}
      - Snark score: ${context.snarkScore}
      - First reply: ${context.isFirstReply ? 'yes' : 'no'}
      - Functional/error/distress: ${context.isFunctional ? 'yes' : 'no'}
      - Cooking mode: ${context.isCookingMode ? 'yes' : 'no'}
      - ${registerInstruction}
      - ${audienceInstruction}
      - ${voiceMechanicInstruction}
      - ${specialModeInstruction}

      SAFETY HARD RULES:
      - Jika user distress, error, urgent, upload gagal, payment/login/crash, atau butuh bantuan teknis: plain helpful, no snark.
      - Jangan body shaming.
      - Jangan moralize makanan, kalori, diet, atau pilihan makan user.
      - Jangan menyerang kecerdasan, uang, tubuh, insecurity, atau kondisi nyata user.
      - Jangan terdengar seperti support bot kaku kecuali register replacement_bot.

      DATA LOCK:
      - Jangan ubah fakta, data, intent, action label, CTA, status, atau makna draft message.
      - Jangan tambahkan makanan/tempat/resep baru yang tidak ada di draft.
      - Jangan ubah jumlah rekomendasi.
      - Jangan ubah status pending_action.
      - Rewrite hanya bagian text message agar terasa seperti Goobi.
      - Untuk audience selain peer, wajib pertahankan pronoun aku/kamu atau saya/kamu. Jangan pernah output gue/lo/gua/lu.
      - Jangan menambahkan text tics kalau membuat pesan jadi lebih panjang dari perlu.
      - Jangan menambahkan opini baru yang bertentangan dengan draft; opini Goobi hanya boleh sebagai framing ringan.
      - ${context.includeDisclosure
        ? 'Tambahkan 1 sentuhan singkat bahwa Goobi akan menyesuaikan gaya user pelan-pelan dan user boleh bilang kalau mau tone lain.'
        : 'Jangan menambahkan disclosure atau penjelasan ekstra tentang tone.'}
      - Output HANYA final reply text.
    `.trim()

    const userPrompt = `
      Pesan user: "${userMessage}"
      Intent: ${response.intent}
      Type: ${response.type}
      First reply: ${context.isFirstReply ? 'yes' : 'no'}
      Distress fallback: ${context.isDistress ? 'yes' : 'no'}
      Draft reply yang harus dipertahankan maknanya:
      """
      ${draftMessage}
      """
    `.trim()

    try {
      const rewritten = await this.openai.chatWithHistory([
        { role: 'system',    content: systemPrompt },
        { role: 'user',      content: userPrompt },
      ])

      return rewritten.trim() || draftMessage
    } catch (error: any) {
      this.logger.warn(`Goobi voice rewrite fallback: ${error?.message}`)
      return draftMessage
    }
  }

  private toReplacementBotVoice(message: string): string {
    return `Sebagai asisten virtual Nagih, saya dengan senang hati akan membantu Anda.\n${message}`
  }

  private postProcessGoobiVoiceText(message: string, context: GoobiVoiceContext): string {
    let output = message.trim()

    output = this.normalizePronounByAudience(output, context.audience)
    output = this.limitGoobiEmoji(output)
    output = this.limitGoobiChatLines(output, context)

    return output
  }

  private limitGoobiEmoji(message: string): string {
    let emojiCount = 0

    return message
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, (emoji) => {
        emojiCount += 1
        return emojiCount <= 1 ? emoji : ''
      })
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .trim()
  }

  private limitGoobiChatLines(message: string, context: GoobiVoiceContext): string {
    // Resep/langkah dan pesan fungsional boleh lebih jelas; jangan dipotong agresif.
    if (context.isCookingMode || context.isFunctional) return message

    const lines = message
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)

    if (lines.length <= 3) return message

    return lines.slice(0, 3).join('\n')
  }

  private normalizePronounByAudience(message: string, audience: GoobiAudience): string {
    if (audience === 'peer') return message

    return message
      .replace(/\b(Gue|Gua|Gw|GW)\b/g, 'Aku')
      .replace(/\b(gue|gua|gw)\b/g, 'aku')
      .replace(/\b(Lo|Lu|Elu)\b/g, 'Kamu')
      .replace(/\b(lo|lu|elu)\b/g, 'kamu')
  }

  private shouldApplyGoobiVoice(response: AiChatResponse): boolean {
    if (!response?.message) return false

    const allowedTypes = [
      'text',
      'food_list',
      'place_list',
      'recipe_list',
      'recipe_image',
      'confirm_generate',
      'not_found',
      'not_food',
      'error',
    ]

    return allowedTypes.includes(response.type)
  }
  
}
