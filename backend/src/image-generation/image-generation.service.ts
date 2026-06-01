import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import OpenAI from 'openai'
import * as fs from 'fs'
import * as path from 'path'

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
  ): Promise<{ file_path: string; duration_generate_seconds: number; duration_save_seconds: number; duration_total_seconds: number }> {
    try {
      const startTotal    = Date.now()
      const prompt        = this.buildPrompt(itemName, category)
      this.logger.log(`Generating: "${itemName}" | Prompt: ${prompt}`)

      const startGenerate = Date.now()
      const response = await this.openai.images.generate({
        model:  'gpt-image-1',
        prompt,
        n:      1,
        size:   '1024x1024',
      })
      const durationGenerate = ((Date.now() - startGenerate) / 1000).toFixed(2)
      this.logger.log(`✅ OpenAI response OK (${durationGenerate}s)`)

      const b64 = response.data[0]?.b64_json
      if (!b64) throw new Error('OpenAI tidak mengembalikan data gambar')

      const startSave   = Date.now()
      const fileName    = this.buildFileName(itemName)
      const filePath    = path.join(this.uploadDir, fileName)
      const imageBuffer = Buffer.from(b64, 'base64')
      fs.writeFileSync(filePath, imageBuffer)
      const durationSave = ((Date.now() - startSave) / 1000).toFixed(2)

      const stats = fs.statSync(filePath)
      if (stats.size < 1000) {
        fs.unlinkSync(filePath)
        throw new Error(`File terlalu kecil (${stats.size} bytes), kemungkinan corrupt`)
      }

      const durationTotal = ((Date.now() - startTotal) / 1000).toFixed(2)
      const relativePath  = `uploads/food-drink/${fileName}`
      this.logger.log(`✅ Tersimpan: ${relativePath} (${stats.size} bytes) | generate: ${durationGenerate}s | save: ${durationSave}s | total: ${durationTotal}s`)

      return {
        file_path:                relativePath,
        duration_generate_seconds: parseFloat(durationGenerate),
        duration_save_seconds:     parseFloat(durationSave),
        duration_total_seconds:    parseFloat(durationTotal),
      }

    } catch (error) {
      this.logger.error(`❌ Gagal generate image untuk "${itemName}"`)
      this.logger.error(`Error: ${error?.message}`)
      this.logger.error(`Detail: ${JSON.stringify(error?.response?.data ?? {})}`)
      throw error
    }
  }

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