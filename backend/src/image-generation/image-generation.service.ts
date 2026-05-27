import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import OpenAI from 'openai'
import * as fs from 'fs'
import * as path from 'path'
import * as https from 'https'
import * as http from 'http'

@Injectable()
export class ImageGenerationService {
  private readonly logger = new Logger(ImageGenerationService.name)
  private readonly openai: OpenAI
  private readonly uploadDir: string

  constructor(private readonly configService: ConfigService) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('GENERATE_IMAGE_KEY'),
      baseURL: this.configService.get<string>('GENERATE_BASE_URL'),
    })

    this.uploadDir = path.join(process.cwd(), 'uploads', 'food-drink')

    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true })
      this.logger.log(`Folder dibuat: ${this.uploadDir}`)
    }

    this.logger.log(`Upload dir: ${this.uploadDir}`)
  }

  async generateImage(
    itemName: string,
    category: 'food' | 'drink' | 'dessert' = 'food',
  ): Promise<string> {
    try {
      // 1. Build prompt
      const prompt = this.buildPrompt(itemName, category)
      this.logger.log(`Generating: "${itemName}" | Prompt: ${prompt}`)

      // 2. Hit DALL-E 2 — 512x512 ~$0.018/image
      const response = await this.openai.images.generate({
        model: 'dall-e-2',
        prompt,
        n: 1,
        size: '512x512',
        response_format: 'b64_json',  // ← GANTI ke b64_json, tidak perlu download via http
      })

      this.logger.log(`✅ OpenAI response OK`)

      const b64 = response.data[0]?.b64_json
      if (!b64) throw new Error('OpenAI tidak mengembalikan data gambar')

      // 3. Decode base64 → buffer → simpan langsung ke file
      const imageBuffer = Buffer.from(b64, 'base64')

      const fileName = this.buildFileName(itemName)
      const filePath = path.join(this.uploadDir, fileName)
      this.logger.log(`📁 Menyimpan ke: ${filePath}`)

      fs.writeFileSync(filePath, imageBuffer)

      // 4. Validasi file benar-benar tersimpan dan tidak kosong
      const stats = fs.statSync(filePath)
      if (stats.size < 1000) {
        fs.unlinkSync(filePath)
        throw new Error(`File terlalu kecil (${stats.size} bytes), kemungkinan corrupt`)
      }

      const relativePath = `uploads/food-drink/${fileName}`
      this.logger.log(`✅ Tersimpan: ${relativePath} (${stats.size} bytes)`)

      return relativePath

    } catch (error) {
      this.logger.error(`❌ Gagal generate image untuk "${itemName}"`)
      this.logger.error(`Error message: ${error?.message}`)
      this.logger.error(`Error detail: ${JSON.stringify(error?.response?.data ?? error?.response ?? {})}`)
      throw error
    }
  }

  /**
   * "Nasi Goreng Spesial" → "nasi_goreng_spesial.png"
   */
  private buildFileName(itemName: string): string {
    const slug = itemName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .substring(0, 100)

    return `${slug}.png`
  }

  private buildPrompt(itemName: string, category: 'food' | 'drink' | 'dessert'): string {
    const styleMap = {
      food:    'indonesian food, white plate, top-down view, natural lighting, white background, appetizing',
      drink:   'drink in clear glass, condensation, natural lighting, white background, refreshing',
      dessert: 'dessert plated, soft lighting, top-down view, white background, delicious',
    }

    return `${itemName}, ${styleMap[category]}, food photography, high quality`
  }
}