import { Controller, Post, Get, Param, UseGuards, Body } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { EatOutLikeService } from './eat-out-like.service'
import { ToggleLikeDto } from './dto/eat-out-like.dto'

@ApiTags('Eat Out - Like')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('eat-out-like')
export class EatOutLikeController {
  constructor(private readonly service: EatOutLikeService) {}

  @Post('action')
  @ApiOperation({ summary: 'Like atau unlike eat out' })
  action(
    @CurrentUser('id') userId: number,
    @Body() dto: ToggleLikeDto,
  ) {
    return this.service.toggleLike(userId, dto)
  }

  @Get('status/:uuid')
  @ApiOperation({ summary: 'Cek status like eat out oleh user yang login' })
  @ApiParam({ name: 'uuid', description: 'UUID eat out' })
  getStatus(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
  ) {
    return this.service.getStatus(userId, uuid)
  }

  @Get('my-likes')
  @ApiOperation({ summary: 'Get semua eat out yang disukai user' })
  getLikedList(@CurrentUser('id') userId: number) {
    return this.service.getLikedList(userId)
  }
}