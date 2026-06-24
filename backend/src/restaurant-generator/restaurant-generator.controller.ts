import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { RestaurantGeneratorService } from './restaurant-generator.service'
import { GenerateRestaurantFromGooglePlaceDto } from './dto/generate-restaurant.dto'
import { InsertGeneratedRestaurantDto } from './dto/insert-generated-restaurant.dto'
import { CurrentUser } from '@/common/decorators/current-user.decorator'

@ApiTags('Restaurant Generator')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('restaurant-generator')
export class RestaurantGeneratorController {
  constructor(private readonly service: RestaurantGeneratorService) {}

  @Get('google-place/quota')
  @ApiOperation({
    summary: 'Cek sisa quota generate preview restaurant hari ini',
  })
  getGooglePlacePreviewQuota(
    @CurrentUser() user: any,
  ) {
    const userId = BigInt(user.id ?? user.sub)
    return this.service.getGooglePlacePreviewQuota(userId)
  }

  @Post('google-place/search-text')
  @ApiOperation({
    summary: 'Preview restaurant dari Google Places Text Search',
    description: 'Menggunakan Google Places API v1 searchText untuk menampilkan hasil preview terlebih dahulu tanpa menyimpan ke database.',
  })
  @ApiBody({ type: GenerateRestaurantFromGooglePlaceDto })
  generateFromGooglePlace(
    @CurrentUser() user: any,
    @Body() dto: GenerateRestaurantFromGooglePlaceDto,
  ) {
    return this.service.previewFromGooglePlace(dto, user.id)
  }

  @Post('google-place/insert')
  @ApiOperation({
    summary: 'Simpan hasil preview Google Places ke database restaurant',
    description: 'Menyimpan hasil preview yang dipilih ke tabel restaurant dengan upsert berdasarkan google_place_id.',
  })
  @ApiBody({ type: InsertGeneratedRestaurantDto })
  insertGeneratedRestaurants(
    @Body() dto: InsertGeneratedRestaurantDto,
  ) {
    return this.service.insertGeneratedRestaurants(dto)
  }
}
