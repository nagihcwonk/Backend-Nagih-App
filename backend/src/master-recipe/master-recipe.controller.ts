import {
  Controller, Get, Post, Put, Delete,
  Param, Body, Query, UseGuards,
  UseInterceptors, UploadedFile, BadRequestException
} from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiConsumes, ApiBody } from '@nestjs/swagger'
import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { v4 as uuidv4 } from 'uuid'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { MasterRecipeService } from './master-recipe.service'
import { CreateMasterRecipeDto, UpdateMasterRecipeDto, QueryMasterRecipeDto, QueryUserRecipeDto } from './dto/master-recipe.dto'

const imageStorage = diskStorage({
  destination: './uploads/master-recipe',
  filename: (_req, file, cb) => {
    cb(null, `${uuidv4()}${extname(file.originalname)}`)
  },
})

const imageFilter = (_req: any, file: Express.Multer.File, cb: any) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowed.includes(file.mimetype)) {
    return cb(new BadRequestException('Format gambar tidak didukung'), false)
  }
  cb(null, true)
}

@ApiTags('Master Recipe')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('master-recipes')
export class MasterRecipeController {
  constructor(private readonly service: MasterRecipeService) {}

  // ==================== MASTER RECIPE ====================

  @Get()
  @ApiOperation({ summary: 'List semua master recipe' })
  findAll(@Query() query: QueryMasterRecipeDto) {
    return this.service.findAll(query)
  }

  @Get(':uuid')
  @ApiOperation({ summary: 'Detail master recipe' })
  @ApiParam({ name: 'uuid' })
  findOne(@Param('uuid') uuid: string) {
    return this.service.findOne(uuid)
  }

  @Post()
  @ApiOperation({ summary: 'Tambah master recipe' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage: imageStorage, fileFilter: imageFilter, limits: { fileSize: 5 * 1024 * 1024 } }))
  create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateMasterRecipeDto,
  ) {
    const imageUrl = file ? `/uploads/master-recipe/${file.filename}` : undefined
    return this.service.create(dto, imageUrl)
  }

  @Put(':uuid')
  @ApiOperation({ summary: 'Update master recipe' })
  @ApiParam({ name: 'uuid' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage: imageStorage, fileFilter: imageFilter, limits: { fileSize: 5 * 1024 * 1024 } }))
  update(
    @Param('uuid') uuid: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UpdateMasterRecipeDto,
  ) {
    const imageUrl = file ? `/uploads/master-recipe/${file.filename}` : undefined
    return this.service.update(uuid, dto, imageUrl)
  }

  @Delete(':uuid')
  @ApiOperation({ summary: 'Hapus master recipe' })
  @ApiParam({ name: 'uuid' })
  remove(@Param('uuid') uuid: string) {
    return this.service.remove(uuid)
  }

  // ==================== USER RECIPE (READ ONLY) ====================

  @Get('user-recipes/list')
  @ApiOperation({ summary: 'List semua user recipe (admin view)' })
  findAllUserRecipes(@Query() query: QueryUserRecipeDto) {
    return this.service.findAllUserRecipes(query)
  }

  @Get('user-recipes/:uuid')
  @ApiOperation({ summary: 'Detail user recipe (admin view)' })
  @ApiParam({ name: 'uuid' })
  findOneUserRecipe(@Param('uuid') uuid: string) {
    return this.service.findOneUserRecipe(uuid)
  }
}