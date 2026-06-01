import { Injectable, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createWriteStream, mkdirSync } from 'fs';
import OpenAI from 'openai';

@Injectable()
export class OpenaiService implements OnModuleInit {
  private client: OpenAI;

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    this.client = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
      baseURL: this.configService.get<string>('OPENAI_BASE_URL'),
    });
  }

  async chat(prompt: string, retries = 1): Promise<string> {
    const models = [
      'gemini/gemini-2.0-flash-lite',
      'gemini/gemini-2.0-flash',    // fallback 1
      'gpt-4o-mini',                // fallback 2
    ]
  
    for (const model of models) {
      try {
        const response = await this.client.chat.completions.create({
          model,
          messages:    [{ role: 'user', content: prompt }],
          max_tokens:  2000,
          temperature: 0.3,
        })
        const content = response.choices[0].message.content ?? ''
        if (content) return content // kalau dapat response, langsung return
      } catch (error: any) {
        const status = error?.status ?? error?.response?.status
        console.warn(`Model ${model} failed (${status}), trying next...`)
  
        if (status === 401 || status === 402) {
          throw new ServiceUnavailableException('Layanan AI tidak tersedia')
        }
        // kalau error lain, coba model berikutnya
        continue
      }
    }
  
    throw new ServiceUnavailableException('Semua model AI gagal merespons')
  }

  async chatWithHistory(
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
  ): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: 'seed-2-0-lite',
      messages,
    });
    return response.choices[0].message.content ?? '';
  }

  async chatStream(prompt: string, onChunk: (chunk: string) => void): Promise<void> {
    const stream = await this.client.chat.completions.create({
      model: 'seed-2-0-lite',
      messages: [{ role: 'user', content: prompt }],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content ?? '';
      if (content) onChunk(content);
    }
  }

  // async generateImage(prompt: string) {
  //   const startTime = Date.now()
  
  //   try {
  //     const response = await this.client.images.generate({
  //       model: 'dall-e-3',
  //       prompt,
  //       n: 1,
  //       size: '1024x1024',
  //       quality: 'standard',
  //     })
  
  //     const durationGenerate = Date.now() - startTime
  //     const openaiUrl = response.data[0].url!
  
  //     const downloadStart = Date.now()
  //     const savedPath = await this.downloadImage(openaiUrl)
  //     const durationDownload = Date.now() - downloadStart
  
  //     return {
  //       image_url: savedPath,
  //       openai_url: openaiUrl,
  //       prompt,
  //       duration_generate_seconds: parseFloat((durationGenerate / 1000).toFixed(2)),
  //       duration_download_seconds: parseFloat((durationDownload / 1000).toFixed(2)),
  //       duration_total_seconds: parseFloat(((durationGenerate + durationDownload) / 1000).toFixed(2)),
  //       model: 'dall-e-3',
  //       generated_at: new Date().toISOString(),
  //     }
  //   } catch (error) {
  //     console.error('Generate image error:', error) // 👈 tangkap error
  //     throw error
  //   }
  // }

  // private async downloadImage(url: string): Promise<string> {
  //   const uploadDir = './uploads/generated'
  //   mkdirSync(uploadDir, { recursive: true })
  
  //   const filename = `${Date.now()}-${Math.round(Math.random() * 1e6)}.png`
  //   const filePath = `${uploadDir}/${filename}`
  
  //   const response = await axios.get(url, {
  //     responseType: 'stream',
  //     timeout: 30000,
  //   })
  
  //   // Ganti pipeline dengan cara klasik menggunakan Promise
  //   await new Promise<void>((resolve, reject) => {
  //     const writer = createWriteStream(filePath)
  //     response.data.pipe(writer)
  //     writer.on('finish', resolve)
  //     writer.on('error', reject)
  //     response.data.on('error', reject)
  //   })
  
  //   return `/uploads/generated/${filename}`
  // }
}