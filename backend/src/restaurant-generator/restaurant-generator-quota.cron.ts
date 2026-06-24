// restaurant-generator-quota.cron.ts

import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { PrismaService } from '../../prisma/prisma.service'

@Injectable()
export class RestaurantGeneratorQuotaCron {
  private readonly logger = new Logger(RestaurantGeneratorQuotaCron.name)
  private readonly previewFeatureKey = 'restaurant_generator_google_place_preview'

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    timeZone: 'Asia/Jakarta',
  })
  async resetDailyPreviewQuota() {
    const today = this.getJakartaDateOnly()

    const result = await this.prisma.userFeatureUsage.updateMany({
      where: {
        feature_key: this.previewFeatureKey,
      },
      data: {
        usage_count: 0,
        usage_date: today,
        last_used_at: null,
      },
    })

    this.logger.log(`Reset restaurant generator preview quota: ${result.count} rows`)
  }

  private getJakartaDateOnly(): Date {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })

    const dateString = formatter.format(new Date())

    return new Date(`${dateString}T00:00:00.000Z`)
  }
}