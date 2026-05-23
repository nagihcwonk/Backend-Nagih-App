import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { EatOutHistoryService } from './eat-out-history.service'
import { RecordHistoryDto, QueryHistoryDto } from './dto/eat-out-history.dto'

@ApiTags('Eat Out - History')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('eat-out-history')
export class EatOutHistoryController {
  constructor(private readonly service: EatOutHistoryService) {}

  @Post('record')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Catat interaksi user dengan eat out / taste profile' })
  record(
    @CurrentUser('id') userId: number,
    @Body() dto: RecordHistoryDto,
  ) {
    return this.service.record(userId, dto)
  }

  @Get()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get riwayat user (digroup by tanggal: Hari Ini, Kemarin, dll)' })
  // @ApiQuery({ name: 'period', required: false, enum: ['today', 'week', 'month'] })
  // @ApiQuery({ name: 'mode',   required: false, enum: ['eat_out', 'taste_profile'] })
  // @ApiQuery({ name: 'action', required: false, enum: ['view', 'like', 'unlike', 'recommend'] })
  findAll(
    @CurrentUser('id') userId: number,
    @Query() query: QueryHistoryDto,
  ) {
    return this.service.findAll(userId, query)
  }

  @Get('stats')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get statistik riwayat + breakdown per mode' })
  getStats(@CurrentUser('id') userId: number) {
    return this.service.getStats(userId)
  }
}