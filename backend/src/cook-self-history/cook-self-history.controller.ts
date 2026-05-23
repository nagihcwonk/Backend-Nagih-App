import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { CookSelfHistoryService } from './cook-self-history.service'
import { RecordCookSelfHistoryDto, QueryCookSelfHistoryDto } from './dto/cook-self-history.dto'

@ApiTags('Cook Self - History')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('cook-self-history')
export class CookSelfHistoryController {
  constructor(private readonly service: CookSelfHistoryService) {}

  @Post('record')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Catat interaksi cook self — auto detect master atau user' })
  record(
    @CurrentUser('id') userId: number,
    @Body() dto: RecordCookSelfHistoryDto,
  ) {
    return this.service.record(userId, dto)
  }

  @Get()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Riwayat cook self digroup by tanggal' })
  // @ApiQuery({ name: 'period', required: false, enum: ['today', 'week', 'month'] })
  // @ApiQuery({ name: 'action', required: false, enum: ['view', 'like', 'unlike', 'cook_done'] })
  findAll(
    @CurrentUser('id') userId: number,
    @Query() query: QueryCookSelfHistoryDto,
  ) {
    return this.service.findAll(userId, query)
  }

  @Get('stats')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Statistik cook self' })
  getStats(@CurrentUser('id') userId: number) {
    return this.service.getStats(userId)
  }
}