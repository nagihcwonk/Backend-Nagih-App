import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { CreateFeedbackDto, QueryFeedbackDto, UpdateFeedbackDto } from './dto/feedback.dto';
import { FeedbackService } from './feedback.service';

@ApiTags('Feedback')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post()
  @ApiOperation({ summary: 'Buat feedback baru milik user login' })
  create(
    @CurrentUser('id') userId: number | bigint,
    @Body() dto: CreateFeedbackDto,
  ) {
    return this.feedbackService.create(userId, dto);
  }

  @Patch(':uuid')
  @ApiOperation({ summary: 'Update feedback milik user login' })
  @ApiParam({ name: 'uuid', description: 'UUID feedback' })
  update(
    @CurrentUser('id') userId: number | bigint,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateFeedbackDto,
  ) {
    return this.feedbackService.update(userId, uuid, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List feedback milik user login' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  findAll(
    @CurrentUser('id') userId: number | bigint,
    @Query() query: QueryFeedbackDto,
  ) {
    return this.feedbackService.findAll(userId, query);
  }
}
