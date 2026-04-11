import {
  Controller, Get, Post, Put, Delete,
  Param, Body, Query, UseGuards,
  UseInterceptors, UploadedFile
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { mkdirSync } from 'fs'
import { EatOutService } from './eat-out.service'
import { CreateEatOutDto, UpdateEatOutDto } from './dto/eat-out.dto'
import { QueryEatOutDto } from './dto/query-eat-out.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

const storage = diskStorage({
  destination: (_, __, cb) => {
    const uploadPath = './uploads/eat-out'
    mkdirSync(uploadPath, { recursive: true })
    cb(null, uploadPath)
  },
  filename: (_, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
    cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
  },
})

@ApiTags('Eat Out')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('eat-out')
export class EatOutController {
  constructor(private readonly eatOutService: EatOutService) {}

  @Get()
  @ApiOperation({ summary: 'Get semua eat out dengan filter & pagination' })
  findAll(@Query() query: QueryEatOutDto) {
    return this.eatOutService.findAll(query)
  }

  @Get(':uuid')
  @ApiOperation({ summary: 'Get detail eat out by UUID' })
  findOne(@Param('uuid') uuid: string) {
    return this.eatOutService.findOne(uuid)
  }

  @Post()
  @ApiOperation({ summary: 'Tambah eat out baru' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage }))
  create(
    @Body() dto: CreateEatOutDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/eat-out/${file.filename}` : undefined
    return this.eatOutService.create(dto, imageUrl)
  }

  @Put(':uuid')
  @ApiOperation({ summary: 'Update eat out' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { storage }))
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateEatOutDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/eat-out/${file.filename}` : undefined
    return this.eatOutService.update(uuid, dto, imageUrl)
  }

  @Delete(':uuid')
  @ApiOperation({ summary: 'Hapus eat out (soft delete)' })
  remove(@Param('uuid') uuid: string) {
    return this.eatOutService.remove(uuid)
  }

  @Post(':uuid/restaurants/:restaurantUuid')
  @ApiOperation({ summary: 'Tambah restoran ke eat out' })
  addRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.addRestaurant(uuid, restaurantUuid)
  }

  @Delete(':uuid/restaurants/:restaurantUuid')
  @ApiOperation({ summary: 'Hapus restoran dari eat out' })
  removeRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.removeRestaurant(uuid, restaurantUuid)
  }
}