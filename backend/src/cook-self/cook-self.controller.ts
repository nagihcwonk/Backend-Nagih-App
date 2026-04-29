import { Controller, Post, Get, Body, Query, Param, UseGuards, Patch } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger'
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
    summary: 'Request resep masak sendiri via n8n',
    description: `
      - message kosong → otomatis pakai taste palette user
      - message diisi → langsung kirim ke n8n
      - session_id kosong → buat session baru
      - session_id diisi → lanjutkan context percakapan
    `,
  })
  requestRecipe(
    @CurrentUser('id') userId: number,
    @Body() dto: RequestRecipeDto,
  ) {
    return this.service.requestRecipe(userId, dto)
  }

  @Patch(':uuid/step')
  updateStep(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateStepDto,
  ) {
    return this.service.updateStepStatus(userId, uuid, dto.step_number, dto.status)
  }

  @Patch(':uuid/ingredient')
  updateIngredient(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateIngredientDto,
  ) {
    return this.service.updateIngredientChecked(userId, uuid, dto.ingredient_id, dto.checked)
  }

  @Get('history')
  @ApiOperation({ summary: 'Get riwayat resep masak sendiri user' })
  getHistory(
    @CurrentUser('id') userId: number,
    @Query() query: QueryCookSelfDto,
  ) {
    return this.service.getHistory(userId, query)
  }

  @Get(':uuid')
  @ApiOperation({ summary: 'Get detail resep by UUID' })
  @ApiParam({ name: 'uuid', description: 'UUID recipe' })
  getOne(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
  ) {
    return this.service.getOne(userId, uuid)
  }
}