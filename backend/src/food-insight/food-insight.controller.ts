import { Controller, Get, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { FoodInsightService } from './food-insight.service'

@ApiTags('Food - Insight AI')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('food-insight')
export class FoodInsightController {
  constructor(private readonly service: FoodInsightService) {}

  @Get()
  @ApiOperation({
    summary: 'Get insight AI pola makan user',
    description: 'Analisis pola makan user berdasarkan semua mode (eat out, taste profile, cook self). Saat ini aktif: eat out.',
  })
  getInsight(@CurrentUser('id') userId: number) {
    return this.service.getInsight(userId)
  }
}