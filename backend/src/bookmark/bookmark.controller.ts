import {
  Controller, Get, Post, Delete,
  Param, Body, UseGuards, Query, Req
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger'
import { BookmarkService } from './bookmark.service'
import { CreateBookmarkDto, QueryBookmarkDto } from './dto/bookmark.dto'
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard'

@ApiTags('Bookmark')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('bookmarks')
export class BookmarkController {
  constructor(private readonly bookmarkService: BookmarkService) {}

  @Get()
  @ApiOperation({ summary: 'Get semua bookmark user' })
  findAll(@Req() req: any, @Query() query: QueryBookmarkDto) {
    return this.bookmarkService.findAll(req.user.id, query)
  }

  @Post()
  @ApiOperation({ summary: 'Tambah bookmark' })
  create(@Req() req: any, @Body() dto: CreateBookmarkDto) {
    return this.bookmarkService.create(req.user.id, dto)
  }

  @Delete(':uuid')
  @ApiOperation({ summary: 'Hapus bookmark' })
  remove(@Req() req: any, @Param('uuid') uuid: string) {
    return this.bookmarkService.remove(req.user.id, uuid)
  }
}