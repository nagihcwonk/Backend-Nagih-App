import {
  Controller, Get, Post, Put, Delete,
  Param, Body, UseGuards,
  UseInterceptors, UploadedFile,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { mkdirSync } from 'fs'
import { FoodDrinkService } from './food-drink.service'
import { CreateFoodDrinkDto, UpdateFoodDrinkDto } from './dto/food-drink.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

const storage = diskStorage({
  destination: (_, __, cb) => {
    const uploadPath = './uploads/food-drink'
    mkdirSync(uploadPath, { recursive: true })
    cb(null, uploadPath)
  },
  filename: (_, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
    cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
  },
})

@ApiTags('Food & Drink')
@Controller('food-drinks')
export class FoodDrinkController {
  constructor(private readonly foodDrinkService: FoodDrinkService) {}

  @Get()
  @ApiOperation({ summary: 'Get semua food & drink' })
  findAll() {
    return this.foodDrinkService.findAll()
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @Get(':uuid')
  @ApiOperation({ summary: 'Get detail food & drink by UUID' })
  findOne(@Param('uuid') uuid: string) {
    return this.foodDrinkService.findOne(uuid)
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @Post()
  @ApiOperation({ summary: 'Tambah food & drink baru' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage }))
  create(
    @Body() dto: CreateFoodDrinkDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/food-drink/${file.filename}` : undefined
    return this.foodDrinkService.create(dto, imageUrl)
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @Put(':uuid')
  @ApiOperation({ summary: 'Update food & drink' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage }))
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateFoodDrinkDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/food-drink/${file.filename}` : undefined
    return this.foodDrinkService.update(uuid, dto, imageUrl)
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @Delete(':uuid')
  @ApiOperation({ summary: 'Hapus food & drink (soft delete)' })
  remove(@Param('uuid') uuid: string) {
    return this.foodDrinkService.remove(uuid)
  }
}