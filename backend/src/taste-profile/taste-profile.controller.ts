import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery, ApiExcludeEndpoint } from '@nestjs/swagger'
import { IsOptional } from 'class-validator'
import { Type } from 'class-transformer'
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
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get taste palette user yang sedang login' })
  getMyProfile(@CurrentUser('id') userId: number) {
    return this.service.getMyProfile(userId)
  }

  @Get('recommendations')
  @ApiOperation({
    summary: 'Get rekomendasi makanan berdasarkan taste palette',
    description: 'Kirim lat & long untuk mendapatkan info restoran terdekat via Google Places.',
  })
  @ApiQuery({ name: 'lat',  required: false, example: -6.2146,   description: 'Latitude user' })
  @ApiQuery({ name: 'long', required: false, example: 106.8451,  description: 'Longitude user' })
  getRecommendations(
    @CurrentUser('id') userId: number,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.service.getRecommendations(userId, userLat, userLong)
  }

  @Post('recommendations/refresh')
  @ApiOperation({ summary: 'Force regenerate rekomendasi (manual)' })
  @ApiQuery({ name: 'lat',  required: false, example: -6.2146  })
  @ApiQuery({ name: 'long', required: false, example: 106.8451 })
  forceRefresh(
    @CurrentUser('id') userId: number,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.service.forceRefresh(userId, userLat, userLong)
  }
}