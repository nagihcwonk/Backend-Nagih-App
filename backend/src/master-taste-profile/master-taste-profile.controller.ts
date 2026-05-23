import {
  Controller, Get, Post, Put, Delete,
  Param, Body, Query, UseGuards,
} from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiExcludeEndpoint } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { MasterTasteProfileService } from './master-taste-profile.service'
import {
  CreateMasterTasteProfileDto,
  UpdateMasterTasteProfileDto,
  QueryMasterTasteProfileDto,
} from './dto/master-taste-profile.dto'

@ApiTags('Master Taste Profile')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('master-taste-profile')
export class MasterTasteProfileController {
  constructor(private readonly service: MasterTasteProfileService) {}

  @Get()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'List semua master taste profile' })
  findAll(@Query() query: QueryMasterTasteProfileDto) {
    return this.service.findAll(query)
  }

  @Get(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Detail master taste profile' })
  @ApiParam({ name: 'uuid' })
  findOne(@Param('uuid') uuid: string) {
    return this.service.findOne(uuid)
  }

  @Post()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Tambah master taste profile baru (manual)' })
  create(@Body() dto: CreateMasterTasteProfileDto) {
    return this.service.create(dto)
  }

  @Put(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Update master taste profile' })
  // @ApiParam({ name: 'uuid' })
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateMasterTasteProfileDto,
  ) {
    return this.service.update(uuid, dto)
  }

  @Delete(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Hapus master taste profile (soft delete)' })
  // @ApiParam({ name: 'uuid' })
  remove(@Param('uuid') uuid: string) {
    return this.service.remove(uuid)
  }
}