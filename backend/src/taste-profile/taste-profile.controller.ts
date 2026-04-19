import { Controller, Get, Post, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { TasteProfileService } from './taste-profile.service'

@ApiTags('Taste Profile')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('taste-profile')
export class TasteProfileController {
  constructor(private readonly service: TasteProfileService) {}

  @Get('my-profile')
  @ApiOperation({ summary: 'Get taste palette user yang sedang login' })
  getMyProfile(@CurrentUser('id') userId: number) {
    return this.service.getMyProfile(userId)
  }

  @Get('recommendations')
  @ApiOperation({
    summary: 'Get rekomendasi makanan berdasarkan taste palette',
    description: 'Return dari cache DB jika masih valid (< 24 jam). Generate baru jika expired.',
  })
  getRecommendations(@CurrentUser('id') userId: number) {
    return this.service.getRecommendations(userId)
  }

  @Post('recommendations/refresh')
  @ApiOperation({
    summary: 'Force regenerate rekomendasi (manual)',
    description: 'Generate ulang rekomendasi AI tanpa menunggu cron harian.',
  })
  forceRefresh(@CurrentUser('id') userId: number) {
    return this.service.forceRefresh(userId)
  }
}