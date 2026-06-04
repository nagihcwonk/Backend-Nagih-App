import {
  Controller, Get, Post, Put, Delete,
  Param, Body, Query, UseGuards,
  UseInterceptors, UploadedFile,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiQuery, ApiExcludeEndpoint } from '@nestjs/swagger'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { mkdirSync } from 'fs'
import { EatOutService } from './eat-out.service'
import { CreateEatOutDto, UpdateEatOutDto } from './dto/eat-out.dto'
import { QueryEatOutDto, QueryEatOutUserDto } from './dto/query-eat-out.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'
import { CurrentUser } from '@/common/decorators/current-user.decorator'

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

  // ==================== ADMIN ====================

  @Get()
  @ApiExcludeEndpoint()
  findAll(
    @Query() query: QueryEatOutDto,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.eatOutService.findAll(query, userLat, userLong)
  }

  @Post()
  @ApiExcludeEndpoint()
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: './uploads/eat-out',
      filename: (req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
        cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
      },
    }),
  }))
  create(
    @Body() dto: CreateEatOutDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/eat-out/${file.filename}` : undefined
    return this.eatOutService.create(dto, imageUrl)
  }

  @Put(':uuid')
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: './uploads/eat-out',
      filename: (req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
        cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
      },
    }),
  }))
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateEatOutDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/eat-out/${file.filename}` : undefined
    return this.eatOutService.update(uuid, dto, imageUrl)
  }

  @Delete(':uuid')
  @ApiExcludeEndpoint()
  remove(@Param('uuid') uuid: string) {
    return this.eatOutService.remove(uuid)
  }

  @Post(':uuid/restaurants/:restaurantUuid')
  @ApiExcludeEndpoint()
  addRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.addRestaurant(uuid, restaurantUuid)
  }

  @Delete(':uuid/restaurants/:restaurantUuid')
  @ApiExcludeEndpoint()
  removeRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.removeRestaurant(uuid, restaurantUuid)
  }

  // ==================== USER ====================

  @Get('user/list')
  @ApiOperation({ summary: 'Get list eat out untuk user (random 10, tanpa pagination)' })
  userFindAll(
    @CurrentUser('id') userId: number,
    @Query() query: QueryEatOutUserDto,
  ) {
    return this.eatOutService.userFindAll(userId, query, query.lat, query.long)
  }

  @Get('user/liked')
  @ApiExcludeEndpoint()
  getLiked(
    @CurrentUser('id') userId: number,
    @Query() query: QueryEatOutUserDto,
  ) {
    return this.eatOutService.getLikedEatOuts(userId, query.lat, query.long)
  }

  @Get('user/:uuid')
  @ApiExcludeEndpoint()
  userFindOne(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Query() query: QueryEatOutUserDto,
  ) {
    return this.eatOutService.userFindOne(userId, uuid, query.lat, query.long)
  }

  // @Post('user/:uuid/like')
  // @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Toggle like/unlike eat out' })
  // toggleLike(
  //   @CurrentUser('id') userId: number,
  //   @Param('uuid') uuid: string,
  // ) {
  //   return this.eatOutService.toggleLike(userId, uuid)
  // }

  // Taruh paling bawah agar tidak menangkap route user/*
  @Get(':uuid')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get detail eat out by UUID' })
  @ApiQuery({ name: 'lat',  required: false, example: -6.2146  })
  @ApiQuery({ name: 'long', required: false, example: 106.8451 })
  findOne(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.eatOutService.findOne(uuid, userLat, userLong, userId)
  }
}