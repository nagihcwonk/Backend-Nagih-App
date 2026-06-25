import { Controller, Post, Get, Patch, Body, Query, Param, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { CookSelfService } from './cook-self.service'
import { RequestRecipeDto, QueryCookSelfDto, UpdateStepDto, UpdateIngredientDto } from './dto/cook-self.dto'

@ApiTags('Cook Self - Masak Sendiri')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('cook-self')
export class CookSelfController {
  constructor(private readonly service: CookSelfService) {}

  @Post('request')
  @ApiOperation({
    summary: 'Request resep masak sendiri',
    description: 'message kosong = 5 resep general (master). message diisi = search per user.',
  })
  @ApiResponse({ status: 404, description: 'Resep tidak ditemukan' })
  requestRecipe(
    @CurrentUser('id') userId: number,
    @Body() dto: RequestRecipeDto,
  ) {
    return this.service.requestRecipe(userId, dto)
  }

  @Get('list')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List resep campuran (random 10, tanpa pagination)',
    description: 'Menampilkan campuran user recipe dan master recipe secara random.',
  })
  getList(@Request() req: any) {
    return this.service.getList(req.user.id)
  }
 

  @Get('history')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Riwayat resep dari search manual user' })
  getHistory(
    @CurrentUser('id') userId: number,
    @Query() query: QueryCookSelfDto,
  ) {
    return this.service.getHistory(userId, query)
  }

  @Get(':uuid')
  @ApiOperation({ summary: 'Detail resep — auto detect master atau user' })
  @ApiParam({ name: 'uuid' })
  getDetail(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
  ) {
    return this.service.getDetail(userId, uuid)
  }

  @Patch(':uuid/ingredient')
  @ApiOperation({ summary: 'Ceklis bahan — auto detect master atau user' })
  @ApiParam({ name: 'uuid' })
  updateIngredient(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateIngredientDto,
  ) {
    return this.service.updateIngredient(userId, uuid, dto.ingredient_id, dto.checked)
  }

  @Patch(':uuid/step')
  @ApiOperation({ summary: 'Tandai step selesai — auto detect master atau user' })
  @ApiParam({ name: 'uuid' })
  updateStep(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateStepDto,
  ) {
    return this.service.updateStep(userId, uuid, dto.step_number, dto.status)
  }
}
