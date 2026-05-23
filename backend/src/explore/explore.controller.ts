import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { ExploreService } from './explore.service'
import { QueryExploreDto } from './dto/explore.dto'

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
}