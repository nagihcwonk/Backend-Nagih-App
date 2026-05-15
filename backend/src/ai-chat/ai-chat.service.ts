import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { OpenaiService } from '../openai/openai.service'
import { GooglePlacesService } from '../google-places/google-places.service'
import { SendMessageDto } from './dto/ai-chat.dto'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'
import * as sharp from 'sharp'


@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name)
  private readonly n8nUrl = 'https://n8n.nagih.tech/webhook/image-generator-masak'

  // Suggested prompts untuk mobile app
  readonly suggestedPrompts = [
    'Sarankan makanan segar',
    'Buatkan resep gado-gado',
    'Carikan restoran padang terdekat',
    'Rekomendasikan minuman dingin',
    'Sarankan makanan berkuah',
    'Buatkan resep ayam goreng',
  ]

  constructor(
    private prisma:       PrismaService,
    private openai:       OpenaiService,
    private googlePlaces: GooglePlacesService,
  ) {}

  // ==================== SEND MESSAGE ====================

  async sendMessage(userId: number, dto: SendMessageDto) {
    const sessionId = dto.session_id ?? `chat-${userId}-${uuidv4()}`

    // Simpan pesan user ke history
    await this.saveChat(userId, sessionId, 'user', dto.message, null, null)

    let response: any

    // Handle konfirmasi generate dari pesan sebelumnya
    if (dto.pending_action && dto.confirm === 'yes') {
      response = await this.handleConfirmedGenerate(userId, sessionId, dto.pending_action, dto.lat, dto.long)
    } else {
      // Klasifikasi intent
      const intent = this.classifyIntent(dto.message)
      this.logger.log(`Intent: ${intent} for message: "${dto.message}"`)

      switch (intent) {
        case 'food_suggestion':
          response = await this.handleFoodSuggestion(userId, sessionId, dto.message, dto.lat, dto.long)
          break
        case 'find_place':
          response = await this.handleFindPlace(userId, sessionId, dto.message, dto.lat, dto.long)
          break
        case 'recipe':
          response = await this.handleRecipe(userId, sessionId, dto.message)
          break
        default:
          response = await this.handleGeneral(userId, sessionId, dto.message)
      }
    }

    // Simpan response AI ke history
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

    // Cari di EatOut DB dulu
    const eatOuts = await this.prisma.eatOut.findMany({
      where: {
        OR: [
          { title:          { contains: keyword } },
          { category:       { contains: keyword } },
          { title_friendly: { contains: keyword } },
          // Tambah search per kata keyword
          ...keyword.split(' ').map(word => ({
            title: { contains: word }
          })),
        ],
        deleted_at: null,
      },
      take: 5,
      include: {
        restaurants: {
          include: { restaurant: true },
          take: 1,
        },
      },
    })

    if (eatOuts.length > 0) {
      // Enrich dengan nearest restaurant kalau ada koordinat
      const enriched = eatOuts.map(e => ({
        eat_out_uuid: e.eat_out_uuid,
        title:        e.title,
        category:     e.category,
        image_url:    e.image_url,
        price:        e.price,
        rating:       e.rating,
        restaurant:   e.restaurants[0]?.restaurant ?? null,
      }))

      return {
        intent:   'food_suggestion',
        message:  `Siap! Untuk **${keyword}** yang kamu minta, ini rekomendasi untukmu:`,
        type:     'food_list',
        data:     enriched,
        metadata: { keyword, source: 'database' },
      }
    }

    // Tidak ada di DB → tanya user mau di-generate
    return {
      intent:  'food_suggestion',
      message: `Belum ada data **${keyword}** di NAGIH. Mau aku generatekan rekomendasinya?`,
      type:    'confirm_generate',
      pending_action: {
        type:    'generate_food',
        keyword,
        message,
      },
      metadata: { keyword, source: 'not_found' },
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
    const keyword  = this.extractKeyword(message)
    const userLat  = lat  ?? -6.2088  // default Jakarta
    const userLong = long ?? 106.8456

    // Cari di Restaurant DB dulu
    const dbRestaurants = await this.prisma.restaurant.findMany({
      where: {
        name:       { contains: keyword },
        deleted_at: null,
      },
      take: 3,
    })

    if (dbRestaurants.length > 0) {
      return {
        intent:   'find_place',
        message:  `Ini beberapa tempat **${keyword}** yang bisa kamu coba:`,
        type:     'place_list',
        data:     dbRestaurants,
        metadata: { keyword, source: 'database' },
      }
    }

    // Tidak ada di DB → cari via Google Places
    try {
      const nearby = await this.googlePlaces.findNearbyRestaurants(keyword, userLat, userLong, 3000)

      if (nearby.length > 0) {
        return {
          intent:   'find_place',
          message:  `Ini tempat **${keyword}** terdekat dari lokasimu:`,
          type:     'place_list',
          data:     nearby,
          metadata: { keyword, source: 'google_places' },
        }
      }
    } catch (error) {
      this.logger.error(`Google Places failed:`, error)
    }

    return {
      intent:   'find_place',
      message:  `Maaf, aku tidak menemukan tempat **${keyword}** di sekitarmu. Coba kata kunci lain?`,
      type:     'not_found',
      metadata: { keyword },
    }
  }

  // ==================== INTENT: RECIPE ====================

  private async handleRecipe(userId: number, sessionId: string, message: string) {
    this.logger.log(`Generating recipe via n8n for: "${message}"`)

    try {
      const response = await axios.post(
        this.n8nUrl,
        { message, sessionId },
        { timeout: 60000 },
      )

      const data    = response.data
      const recipes = Array.isArray(data) ? data : [data]

      return {
        intent:   'recipe',
        message:  `Ini resep **${this.extractKeyword(message)}** untukmu:`,
        type:     'recipe_list',
        data:     recipes,
        metadata: { source: 'n8n' },
      }
    } catch (error) {
      this.logger.error(`n8n recipe failed:`, error)
      return {
        intent:  'recipe',
        message: 'Maaf, gagal generate resep saat ini. Coba lagi nanti ya!',
        type:    'error',
      }
    }
  }

  // ==================== INTENT: GENERAL ====================

  private async handleGeneral(userId: number, sessionId: string, message: string) {
    // Ambil taste palette user untuk context
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })

    const tasteContext = tastePalette
      ? `User suka: ${(tastePalette.taste_type as string[]).join(', ')}. Pedas: ${tastePalette.spicy}/10, Gurih: ${tastePalette.savory}/10.`
      : ''

    const prompt = `
      Kamu adalah AI asisten kuliner NAGIH, aplikasi rekomendasi jajanan Indonesia.
      Kamu hanya bisa membantu seputar makanan, minuman, resep, dan restoran.
      ${tasteContext}

      User bertanya: "${message}"

      Jawab dengan singkat, ramah, dan personal. Maksimal 3 kalimat.
      Kalau pertanyaan di luar topik makanan, arahkan kembali ke topik kuliner.
          `.trim()

    try {
      const aiResponse = await this.openai.chat(prompt)
      return {
        intent:  'general',
        message: aiResponse,
        type:    'text',
      }
    } catch {
      return {
        intent:  'general',
        message: 'Maaf, aku tidak bisa menjawab itu. Coba tanya tentang makanan, minuman, atau resep ya!',
        type:    'text',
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

      // Generate via AI
      const prompt = `
        Kamu adalah AI food recommender NAGIH (aplikasi jajanan Indonesia).
        Rekomendasikan 3 ${keyword} Indonesia yang sesuai dengan keyword tersebut.

        PENTING: Rekomendasikan HANYA yang sesuai dengan "${keyword}".
        Kalau keyword mengandung "minuman" → rekomendasikan minuman saja.
        Kalau keyword mengandung "makanan" → rekomendasikan makanan saja.
        Kalau keyword spesifik → rekomendasikan yang sesuai.

        Response JSON (tanpa markdown):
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
        const raw    = await this.openai.chat(prompt)
        const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
        const recs   = parsed.rekomendasi ?? []

        // Simpan ke EatOut DB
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

        // Enrich dengan nearby restaurant
        const enriched = await Promise.all(
          saved.map(async e => {
            const nearby = await this.googlePlaces.findNearbyRestaurants(e.title, userLat, userLong, 2000)
            return {
              eat_out_uuid: e.eat_out_uuid,
              title:        e.title,
              category:     e.category,
              image_url:    e.image_url,
              price:        e.price,
              rating:       e.rating,
              nearest_restaurant: nearby[0] ?? null,
            }
          })
        )

        return {
          intent:   'food_suggestion',
          message:  `Oke! Aku sudah generatekan **${keyword}** untukmu dan menyimpannya ke NAGIH:`,
          type:     'food_list',
          data:     enriched,
          metadata: { keyword, source: 'ai_generated' },
        }
      } catch (error) {
        this.logger.error(`Generate food failed:`, error)
        return {
          intent:  'food_suggestion',
          message: 'Maaf, gagal generate rekomendasi. Coba lagi nanti ya!',
          type:    'error',
        }
      }
    }

    return {
      intent:  'general',
      message: 'Oke, tidak jadi. Ada yang bisa aku bantu lagi?',
      type:    'text',
    }
  }

  // ==================== GET HISTORY ====================

  async getHistory(userId: number, sessionId: string) {
    const chats = await this.prisma.aiChatHistory.findMany({
      where:   { user_id: userId, session_id: sessionId },
      orderBy: { created_at: 'asc' },
    })

    return {
      message: 'Riwayat chat',
      data:    chats,
      meta:    { total: chats.length, session_id: sessionId },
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

  async analyzeImage(userId: number, file: Express.Multer.File, sessionId?: string) {
    const sid = sessionId ?? `chat-${userId}-${uuidv4()}`
   
    // Simpan pesan user ke history
    await this.saveChat(
      userId,
      sid,
      'user',
      '[Mengirim foto makanan untuk dianalisis]',
      'recipe_image',
      { file_mimetype: file.mimetype, file_size: file.size },
    )
   
    const response = await this.handleImageRecipe(file)
   
    // Simpan response AI ke history
    await this.saveChat(
      userId,
      sid,
      'assistant',
      response.message,
      response.intent ?? null,
      {
        type:     response.type,
        data:     response.data     ?? null,
        metadata: response.metadata ?? null,
      },
    )
   
    return {
      message:    'OK',
      session_id: sid,
      data:       response,
    }
  }
   
  private async handleImageRecipe(file: Express.Multer.File) {
    let compressed: Buffer
  
    try {
      compressed = await sharp(file.buffer)
        .resize(800, 800, { fit: 'inside' })
        .jpeg({ quality: 80 })
        .toBuffer()
      this.logger.log(`Image compressed: ${compressed.length} bytes`)
    } catch (sharpError) {
      this.logger.error(`Sharp error: ${sharpError.message}`)
      throw sharpError
    }
  
    const base64Image = compressed.toString('base64')
    const mimeType    = 'image/jpeg'
  
    const prompt = `
      Kamu adalah chef profesional Indonesia dari aplikasi NAGIH.
  
      LANGKAH 1: Periksa apakah gambar ini menampilkan makanan atau minuman.
      - Jika BUKAN makanan/minuman (contoh: pemandangan, orang, hewan, benda, dll), balas dengan JSON:
        { "is_food": false, "reason": "<alasan singkat kenapa bukan makanan/minuman>" }
  
      - Jika YA makanan/minuman, balas dengan JSON resep lengkap berikut:
        {
          "is_food": true,
          "nama_makanan": "<nama makanan/minuman>",
          "deskripsi": "<deskripsi menarik 2-3 kalimat, jelaskan cita rasa dan keunikannya>",
          "waktu_masak": "<estimasi waktu, contoh: 45 menit>",
          "porsi": "<jumlah porsi, contoh: 4 porsi>",
          "tingkat_kesulitan": "<Mudah / Sedang / Sulit>",
          "bahan": [
            {
              "kategori": "<nama kategori sesuai makanan, AI tentukan sendiri>",
              "items": ["<bahan lengkap dengan takaran dan cara persiapan>"]
            }
          ],
          "langkah": [
            {
              "step": 1,
              "judul": "<judul singkat langkah>",
              "instruksi": "<instruksi detail>",
              "durasi": "<estimasi durasi>"
            }
          ],
          "tips": ["<tips memasak atau variasi>"]
        }
  
      WAJIB: Balas HANYA JSON murni. DILARANG menulis teks apapun sebelum atau sesudah JSON.
      LANGSUNG mulai dengan { dan akhiri dengan }.
    `.trim()
  
    try {
      const response = await axios.post(
        `${process.env.OPENAI_BASE_URL}/chat/completions`,
        {
          model:      'gemini/gemini-2.0-flash-lite',
          max_tokens: 1500,
          messages: [
            {
              role:    'user',
              content: [
                {
                  type:      'image_url',
                  image_url: { url: `data:${mimeType};base64,${base64Image}` },
                },
                {
                  type: 'text',
                  text: prompt,
                },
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
  
      const raw      = response.data.choices?.[0]?.message?.content ?? ''
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error(`No JSON found in response: ${raw}`)
  
      const result = JSON.parse(jsonMatch[0])
  
      // Tolak kalau bukan makanan/minuman
      if (!result.is_food) {
        return {
          intent:  'recipe_image',
          message: `Ups! Sepertinya gambar yang kamu kirim bukan makanan atau minuman. ${result.reason ?? 'Coba upload foto makanan atau minuman ya!'}`,
          type:    'not_food',
          data:    null,
          metadata: { source: 'vision_ai', model: 'gemini/gemini-2.0-flash-lite' },
        }
      }
  
      return {
        intent:  'recipe_image',
        message: `Ini resep **${result.nama_makanan}** dari foto yang kamu kirim:`,
        type:    'recipe_image',
        data:    result,
        metadata: { source: 'vision_ai', model: 'gemini/gemini-2.0-flash-lite' },
      }
    } catch (error) {
      this.logger.error(`Status: ${error?.response?.status}`)
      this.logger.error(`Response data: ${JSON.stringify(error?.response?.data)}`)
      this.logger.error(`Message: ${error?.message}`)
  
      return {
        intent:  'recipe_image',
        message: 'Maaf, aku tidak bisa menganalisis gambar ini. Pastikan foto menampilkan makanan dengan jelas ya!',
        type:    'error',
        metadata: {
          source: 'vision_ai',
          debug: {
            status:  error?.response?.status,
            message: error?.response?.data ?? error?.message,
          },
        },
      }
    }
  }

  // ==================== HELPERS ====================

  private classifyIntent(message: string): string {
    const lower = message.toLowerCase()

    if (/resep|masak|bahan|cara buat|cara masak|bikin/.test(lower)) return 'recipe'

    if (/carikan|cari tempat|restoran|warung|makan di|tempat makan|terdekat/.test(lower)) return 'find_place'

    if (/saran|sarankan|rekomendasikan|mau makan|mau minum|pengen|lagi pengen|makanan|minuman|jajanan|rekomendasi/.test(lower)) return 'food_suggestion'

    return 'general'
  }

  private extractKeyword(message: string): string {
    const stopWords = [
      'sarankan', 'saran', 'rekomendasikan', 'rekomendasi', 'carikan', 'cari',
      'buatkan', 'buat', 'mau', 'pengen', 'lagi', 'aku', 'saya',
      'yang', 'enak', 'dong', 'donk', 'ya', 'yuk', 'deh', 'nih', 'dong',
      'tempat', 'restoran', 'warung', 'resep',
    ]
  
    // Hapus stopwords tapi pertahankan kata penting seperti "minuman", "makanan"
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
}