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

@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name)
  private readonly n8nUrl = 'https://n8n.nagih.tech/webhook/image-generator-masak'

  readonly suggestedPrompts = [
    'Sarankan makanan segar',
    'Buatkan resep gado-gado',
    'Carikan restoran padang terdekat',
    'Rekomendasikan minuman dingin',
    'Resep masak sendiri ayam goreng',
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

    await this.saveChat(userId, sessionId, 'user', dto.message, null, null)

    let response: any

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
        default:
          response = {
            intent:       'out_of_scope',
            action_label: 'Pesan tidak dikenali',
            message:      'Maaf, aku hanya bisa membantu dengan:\n1. Buatkan Resep\n2. Sarankan Minuman\n3. Sarankan Makanan\n4. Carikan Restoran\n\nCoba awali pesanmu dengan salah satu kata kunci di atas ya!',
            type:         'text',
          }
      }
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
        ...(response.metadata ?? {}),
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

  // private async handleGeneral(userId: number, sessionId: string, message: string) {
  //   const tastePalette = await this.prisma.tastePalette.findUnique({
  //     where: { user_id: userId },
  //   })

  //   const tasteContext = tastePalette
  //     ? `User suka: ${(tastePalette.taste_type as string[]).join(', ')}. Pedas: ${tastePalette.spicy}/10, Gurih: ${tastePalette.savory}/10.`
  //     : ''

  //   const prompt = `
  //     Kamu adalah AI asisten kuliner NAGIH, aplikasi rekomendasi jajanan Indonesia.
  //     Kamu hanya bisa membantu seputar makanan, minuman, resep, dan restoran.
  //     ${tasteContext}

  //     User bertanya: "${message}"

  //     Jawab dengan singkat, ramah, dan personal. Maksimal 3 kalimat.
  //     Kalau pertanyaan di luar topik makanan, arahkan kembali ke topik kuliner.
  //   `.trim()

  //   try {
  //     const aiResponse = await this.openai.chat(prompt)
  //     return {
  //       intent:       'general',
  //       action_label: 'Menjawab pertanyaanmu',
  //       message:      aiResponse,
  //       type:         'text',
  //     }
  //   } catch {
  //     return {
  //       intent:       'general',
  //       action_label: 'Menjawab pertanyaanmu',
  //       message:      'Maaf, aku tidak bisa menjawab itu. Coba tanya tentang makanan, minuman, atau resep ya!',
  //       type:         'text',
  //     }
  //   }
  // }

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
console.log('raw AI response:', cleaned) // tambah ini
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

        const saved = await Promise.all(
          recs.map(async (rec: any) => {
            const existing = await this.prisma.eatOut.findFirst({
              where: { title: rec.name, deleted_at: null },
            })
            if (existing) return existing

            return this.prisma.eatOut.create({
              data: {
                title:                 rec.name,
                title_friendly:        (rec.description ?? '').substring(0, 255),
                category:              rec.category       ?? 'Lainnya',
                type_mood:             rec.type_mood      ?? 'santai',
                price:                 0,
                rating:                0,
                is_halal:              true,
                score_pedas:           rec.score_pedas           ?? 0,
                score_gurih:           rec.score_gurih           ?? 0,
                score_berkuah:         rec.score_berkuah         ?? 0,
                score_manis:           rec.score_manis           ?? 0,
                score_toleransi_aroma: rec.score_toleransi_aroma ?? 0,
              },
            })
          })
        )

        const enriched = await Promise.all(
          saved.map(async e => {
            const eatOut = await this.prisma.eatOut.findUnique({
              where:  { eat_out_uuid: e.eat_out_uuid, deleted_at: null },
              select: {
                restaurants: {
                  include: { restaurant: true },
                  take: 1,
                },
              },
            })

            return {
              eat_out_uuid:       e.eat_out_uuid,
              title:              e.title,
              category:           e.category,
              image_url:          e.image_url,
              price:              e.price,
              rating:             e.rating,
              nearest_restaurant: eatOut?.restaurants?.[0]?.restaurant ?? null,
            }
          })
        )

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
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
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
   
    if (lower.startsWith('buatkan resep'))     return 'recipe'
    if (lower.startsWith('sarankan minuman'))  return 'food_suggestion'
    if (lower.startsWith('sarankan makanan'))  return 'food_suggestion'
    if (lower.startsWith('carikan restoran'))  return 'find_place'
   
    return 'out_of_scope'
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
  
}