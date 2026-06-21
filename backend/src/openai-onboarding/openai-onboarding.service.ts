import { Injectable, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createWriteStream, mkdirSync } from 'fs';
import OpenAI from 'openai';

@Injectable()
export class OpenaiOnboardingService {
  private client: OpenAI;
  
  constructor(private configService: ConfigService) {}

  onModuleInit() {
    this.client = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_ONBOARDING_KEY'),
      baseURL: this.configService.get<string>('OPENAI_BASE_URL'),
    });
  }

  async chat(prompt: string, retries = 1): Promise<string> {
    const models = [
      'gemini/gemini-2.5-flash-lite',
      'gemini/gemini-2.5-flash',    // fallback 1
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
}
