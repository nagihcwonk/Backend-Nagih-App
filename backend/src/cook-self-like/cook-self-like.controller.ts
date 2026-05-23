import { Controller, Post, Get, Param, Body, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { CookSelfLikeService } from './cook-self-like.service'
import { ToggleCookSelfLikeDto } from './dto/cook-self-like.dto'

@ApiTags('Cook Self - Like')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('cook-self-like')
export class CookSelfLikeController {
  constructor(private readonly service: CookSelfLikeService) {}

  @Post('action')
  @ApiOperation({ summary: 'Like/unlike resep — auto detect master atau user' })
  action(
    @CurrentUser('id') userId: number,
    @Body() dto: ToggleCookSelfLikeDto,
  ) {
    return this.service.toggleLike(userId, dto)
  }

  @Get('status/:uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Cek status like resep' })
  // @ApiParam({ name: 'uuid' })
  getStatus(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
  ) {
    return this.service.getStatus(userId, uuid)
  }

  @Get('my-likes')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Semua resep yang disukai (master + user)' })
  getLikedList(@CurrentUser('id') userId: number) {
    return this.service.getLikedList(userId)
  }
}