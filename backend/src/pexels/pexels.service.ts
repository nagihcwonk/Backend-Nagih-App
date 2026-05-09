import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import axios from 'axios'
import * as fs from 'fs'
import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'

@Injectable()
export class PexelsService {
  private readonly logger = new Logger(PexelsService.name)
  private readonly apiKey: string
  private readonly baseUrl = 'https://api.pexels.com/v1'

  constructor(private config: ConfigService) {
    this.apiKey = this.config.get<string>('PEXELS_API_KEY') ?? ''
  }

  /**
   * Search foto dari Pexels berdasarkan keyword
   * lalu download dan simpan ke lokal.
   */
  async searchAndDownload(keyword: string, folder: 'eat-out' | 'restaurant'): Promise<string | null> {
    try {
      this.logger.log(`Pexels search: ${keyword}`)

      const response = await axios.get(`${this.baseUrl}/search`, {
        headers: { Authorization: this.apiKey },
        params: {
          query:    `${keyword} food Indonesia`,
          per_page: 1,
          page:     1,
        },
        timeout: 10000,
      })

      const photo = response.data?.photos?.[0]
      if (!photo) return await this.searchFallback(keyword, folder)

      const imageUrl = photo.src?.medium ?? photo.src?.original
      if (!imageUrl) return null

      return await this.downloadAndSave(imageUrl, folder)
    } catch (error) {
      this.logger.error(`Pexels search failed for "${keyword}":`, error)
      return null
    }
  }

  private async searchFallback(keyword: string, folder: 'eat-out' | 'restaurant'): Promise<string | null> {
    try {
      const simpleKeyword = keyword.split(' ')[0]
      const response = await axios.get(`${this.baseUrl}/search`, {
        headers: { Authorization: this.apiKey },
        params: { query: `${simpleKeyword} Indonesian food`, per_page: 1, page: 1 },
        timeout: 10000,
      })
      const photo = response.data?.photos?.[0]
      if (!photo) return null
      const imageUrl = photo.src?.medium ?? photo.src?.original
      if (!imageUrl) return null
      return await this.downloadAndSave(imageUrl, folder)
    } catch { return null }
  }

  private async downloadAndSave(imageUrl: string, folder: string): Promise<string | null> {
    try {
      const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 15000 })
      const ext      = response.headers['content-type']?.includes('png') ? 'png' : 'jpg'
      const filename = `${uuidv4()}.${ext}`
      const uploadDir = path.join(process.cwd(), 'uploads', folder)
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })
      fs.writeFileSync(path.join(uploadDir, filename), response.data)
      return `/uploads/${folder}/${filename}`
    } catch (error) {
      this.logger.error(`Failed to download photo:`, error)
      return null
    }
  }
}