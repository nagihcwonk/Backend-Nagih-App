import { Controller, Get, Query, UseGuards, Req } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger'
import { HistoryService } from './history.service'
import { QueryUnifiedHistoryDto } from './dto/history.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

@ApiTags('History')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('history')
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Get()
  @ApiOperation({ summary: 'Get riwayat gabungan (eat out + recipe)' })
  findAll(@Req() req: any, @Query() query: QueryUnifiedHistoryDto) {
    return this.historyService.findAll(req.user.id, query)
  }
}