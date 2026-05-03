import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { TasteProfileService } from './taste-profile.service'

@Injectable()
export class TasteProfileScheduler {
  private readonly logger = new Logger(TasteProfileScheduler.name)

  constructor(private readonly tasteProfileService: TasteProfileService) {}

  // Setiap hari jam 03:00 pagi WIB (UTC+7 = 20:00 UTC)
  // @Cron('0 20 * * *', { name: 'daily-taste-profile-generation' })
  // @Cron('*/5 * * * *', { name: 'daily-taste-profile-generation' })
  async handleDailyGeneration() {
    this.logger.log('🕒 Cron: Daily taste profile generation started')

    try {
      const result = await this.tasteProfileService.generateAllUsers()
      this.logger.log(`✅ Cron done: ${result.success}/${result.total} success`)
    } catch (error) {
      this.logger.error('❌ Cron failed:', error)
    }
  }
}