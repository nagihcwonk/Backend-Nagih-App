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
import { QueryEatOutDto } from './dto/query-eat-out.dto'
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
  // @ApiOperation({ summary: 'Get semua eat out dengan filter & pagination' })
  // @ApiQuery({ name: 'lat',  required: false, example: -6.2146  })
  // @ApiQuery({ name: 'long', required: false, example: 106.8451 })
  findAll(
    @Query() query: QueryEatOutDto,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.eatOutService.findAll(query, userLat, userLong)
  }

  @Get(':uuid')
  // @ApiExcludeEndpoint()
  @ApiOperation({ summary: 'Get detail eat out by UUID' })
  @ApiQuery({ name: 'lat',  required: false, example: -6.2146  })
  @ApiQuery({ name: 'long', required: false, example: 106.8451 })
  findOne(
    @Param('uuid') uuid: string,
    @Query('lat')  lat?:  string,
    @Query('long') long?: string,
  ) {
    const userLat  = lat  ? parseFloat(lat)  : undefined
    const userLong = long ? parseFloat(long) : undefined
    return this.eatOutService.findOne(uuid, userLat, userLong)
  }

  @Post()
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Tambah eat out baru' })
  // @ApiConsumes('multipart/form-data')
  // @UseInterceptors(FileInterceptor('image', { storage }))
  create(
    @Body() dto: CreateEatOutDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/eat-out/${file.filename}` : undefined
    return this.eatOutService.create(dto, imageUrl)
  }

  @Put(':uuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Update eat out' })
  // @ApiConsumes('multipart/form-data')
  // @UseInterceptors(FileInterceptor('image', { storage }))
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
  // @ApiOperation({ summary: 'Hapus eat out (soft delete)' })
  remove(@Param('uuid') uuid: string) {
    return this.eatOutService.remove(uuid)
  }

  @Post(':uuid/restaurants/:restaurantUuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Tambah restoran ke eat out' })
  addRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.addRestaurant(uuid, restaurantUuid)
  }

  @Delete(':uuid/restaurants/:restaurantUuid')
  @ApiExcludeEndpoint()
  // @ApiOperation({ summary: 'Hapus restoran dari eat out' })
  removeRestaurant(
    @Param('uuid') uuid: string,
    @Param('restaurantUuid') restaurantUuid: string,
  ) {
    return this.eatOutService.removeRestaurant(uuid, restaurantUuid)
  }

  // ==================== USER ====================

  @Get('user/list')
  userFindAll(
    @CurrentUser('id') userId: number,
    @Query() query: QueryEatOutDto,
  ) {
    return this.eatOutService.userFindAll(userId, query, query.lat, query.long)
  }

  @Get('user/liked')
  @ApiExcludeEndpoint()
  getLiked(
    @CurrentUser('id') userId: number,
    @Query() query: QueryEatOutDto,
  ) {
    return this.eatOutService.getLikedEatOuts(userId, query.lat, query.long)
  }

  @Get('user/:uuid')
  @ApiExcludeEndpoint()
  userFindOne(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
    @Query() query: QueryEatOutDto,
  ) {
    return this.eatOutService.userFindOne(userId, uuid, query.lat, query.long)
  }

  @Post('user/:uuid/like')
  @ApiExcludeEndpoint()
  @ApiOperation({ summary: 'Toggle like/unlike eat out' })
  toggleLike(
    @CurrentUser('id') userId: number,
    @Param('uuid') uuid: string,
  ) {
    return this.eatOutService.toggleLike(userId, uuid)
  }
}