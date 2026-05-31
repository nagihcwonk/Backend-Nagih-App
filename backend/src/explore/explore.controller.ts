import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { ExploreService } from './explore.service'
import { QueryExploreDto, QueryExploreRecipesDto, QueryExploreRestaurantsDto } from './dto/explore.dto'
import { CurrentUser } from '@/common/decorators/current-user.decorator'

@ApiTags('Explore')
@Controller('explore')
export class ExploreController {
  constructor(private readonly exploreService: ExploreService) {}

  @Get()
  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Jelajahi',
    description: 'Rekomendasi masakan & restoran berdasarkan taste profile user. Mendukung filter mood, harga, halal, terdekat, dan rating tertinggi.',
  })
  explore(@Request() req: any, @Query() query: QueryExploreDto) {
    return this.exploreService.explore(req.user.id, query)
  }

  @Get('recipes')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Lihat semua rekomendasi masakan' })
  @ApiQuery({ name: 'search', required: false })
  getAllRecipes(
    @CurrentUser('id') userId: number,
    @Query() query: QueryExploreRecipesDto,
  ) {
    return this.exploreService.getAllRecipes(userId, query)
  }
  
  @Get('restaurants')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Lihat semua rekomendasi restoran' })
  @ApiQuery({ name: 'search',     required: false })
  @ApiQuery({ name: 'mood',       required: false })
  @ApiQuery({ name: 'halal',      required: false, type: Boolean })
  @ApiQuery({ name: 'top_rating', required: false, type: Boolean })
  @ApiQuery({ name: 'nearest',    required: false, type: Boolean })
  @ApiQuery({ name: 'price_min',  required: false, type: Number })
  @ApiQuery({ name: 'price_max',  required: false, type: Number })
  @ApiQuery({ name: 'lat',        required: false, type: Number })
  @ApiQuery({ name: 'long',       required: false, type: Number })
  getAllRestaurants(
    @CurrentUser('id') userId: number,
    @Query() query: QueryExploreRestaurantsDto,
  ) {
    return this.exploreService.getAllRestaurants(userId, query)
  }
}