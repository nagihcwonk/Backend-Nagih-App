import {
  Controller, Get, Put, Delete,
  Param, Body, Query, UseGuards, Patch
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam } from '@nestjs/swagger'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { UserService } from './user.service'
import { QueryUserDto } from './dto/query-user.dto'
import { ChangePasswordDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto'

@ApiTags('User')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // ==================== PROFILE SENDIRI ====================

  @Get('me')
  @ApiOperation({ summary: 'Get profil user yang sedang login' })
  getProfile(@CurrentUser('id') userId: number) {
    return this.userService.getProfile(userId)
  }

  @Put('me')
  @ApiOperation({ summary: 'Update profil user yang sedang login' })
  updateProfile(
    @CurrentUser('id') userId: number,
    @Body() dto: UpdateUserDto,
  ) {
    // Ambil uuid dari userId dulu via service
    return this.userService.updateByUserId(userId, dto)
  }

  // ==================== ADMIN CRUD ====================

  @Get()
  @ApiOperation({ summary: 'Get semua user (admin)' })
  findAll(@Query() query: QueryUserDto) {
    return this.userService.findAll(query)
  }

  @Get(':uuid')
  @ApiOperation({ summary: 'Get detail user by UUID (admin)' })
  @ApiParam({ name: 'uuid', description: 'UUID user' })
  findOne(@Param('uuid') uuid: string) {
    return this.userService.findOne(uuid)
  }

  @Put(':uuid')
  @ApiOperation({ summary: 'Update user by UUID (admin)' })
  @ApiParam({ name: 'uuid', description: 'UUID user' })
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.userService.update(uuid, dto)
  }

  @Patch('me/change-password')
  @ApiOperation({ summary: 'Ganti password user yang sedang login' })
  changePassword(
    @CurrentUser('id') userId: number,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.userService.changePassword(userId, dto)
  }

  @Patch(':uuid/status')
  @ApiOperation({ summary: 'Update status user: active | inactive | banned (admin)' })
  @ApiParam({ name: 'uuid', description: 'UUID user' })
  updateStatus(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.userService.updateStatus(uuid, dto)
  }

  @Delete(':uuid')
  @ApiOperation({ summary: 'Soft delete user (admin)' })
  @ApiParam({ name: 'uuid', description: 'UUID user' })
  remove(@Param('uuid') uuid: string) {
    return this.userService.remove(uuid)
  }
}