import {
  Controller, Get, Post, Put, Delete,
  Param, Body, UseGuards,
  UseInterceptors, UploadedFile,
  Query
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiExcludeEndpoint } from '@nestjs/swagger'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { mkdirSync } from 'fs'
import { RestaurantService } from './restaurant.service'
import { CreateRestaurantDto, UpdateRestaurantDto } from './dto/restaurant.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { QueryRestaurantDto } from './dto/query-restaurant.dto'

const storage = diskStorage({
  destination: (_, __, cb) => {
    const uploadPath = './uploads/restaurant'
    mkdirSync(uploadPath, { recursive: true })
    cb(null, uploadPath)
  },
  filename: (_, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
    cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
  },
})

@ApiTags('Restaurant')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('restaurants')
export class RestaurantController {
  constructor(private readonly restaurantService: RestaurantService) {}

  @Get()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get semua restoran' })
  findAll(@Query() query: QueryRestaurantDto) {
    return this.restaurantService.findAll(query)
  }

  @Get(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Get detail restoran by UUID' })
  findOne(@Param('uuid') uuid: string) {
    return this.restaurantService.findOne(uuid)
  }

  @Post()
  @ApiExcludeEndpoint()
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: './uploads/restaurant',
      filename: (req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
        cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
      },
    }),
  }))
  create(
    @Body() dto: CreateRestaurantDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/restaurant/${file.filename}` : undefined
    return this.restaurantService.create(dto, imageUrl)
  }

  @Put(':uuid')
  @ApiExcludeEndpoint()
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: './uploads/restaurant',
      filename: (req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
        cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
      },
    }),
  }))
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateRestaurantDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/restaurant/${file.filename}` : undefined
    return this.restaurantService.update(uuid, dto, imageUrl)
  }

  @Delete(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Hapus restoran (soft delete)' })
  remove(@Param('uuid') uuid: string) {
    return this.restaurantService.remove(uuid)
  }
}