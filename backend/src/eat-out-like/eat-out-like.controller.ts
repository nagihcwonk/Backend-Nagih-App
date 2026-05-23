import { Controller, Post, Get, Param, Query, UseGuards, Body } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiExcludeEndpoint } from '@nestjs/swagger'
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
  @ApiOperation({
    summary: 'Like atau unlike eat out',
    description: 'Kirim mode: eat_out (default) atau taste_profile',
  })
  action(
    @CurrentUser('id') userId: number,
    @Body() dto: ToggleLikeDto,
  ) {
    return this.service.toggleLike(userId, dto)
  }

  @Get('status/:uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Cek status like eat out' })
  // @ApiParam({ name: 'uuid', description: 'UUID eat out' })
  // @ApiQuery({ name: 'mode', required: false, enum: ['eat_out', 'taste_profile'], description: 'Default: eat_out' })
  getStatus(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Query('mode') mode?: string,
  ) {
    return this.service.getStatus(userId, uuid, mode)
  }

  @Get('my-likes')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get semua yang disukai user' })
  // @ApiQuery({
  //   name:     'mode',
  //   required: false,
  //   enum:     ['semua', 'eat_out', 'taste_profile'],
  //   description: 'Filter by mode. Default: semua',
  // })
  getLikedList(
    @CurrentUser('id') userId: number,
    @Query('mode') mode?: string,
  ) {
    return this.service.getLikedList(userId, mode)
  }

  @Get('my-likes/summary')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get jumlah likes per mode (eat_out & taste_profile)' })
  getMyLikesGrouped(@CurrentUser('id') userId: number) {
    return this.service.getMyLikesGrouped(userId)
  }
}