import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateFeedbackDto,
  QueryFeedbackDto,
  UpdateFeedbackDto,
} from './dto/feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  private get feedbackModel() {
    return (this.prisma as any).feedback;
  }

  private toBigIntUserId(userId: number | bigint) {
    return BigInt(userId.toString());
  }

  private readonly feedbackSelect = {
    feedback_uuid: true,
    title: true,
    feedback: true,
    created_at: true,
    updated_at: true,
  };

  async create(userId: number | bigint, dto: CreateFeedbackDto) {
    const data = await this.feedbackModel.create({
      data: {
        user_id: this.toBigIntUserId(userId),
        title: dto.title,
        feedback: dto.feedback,
      },
      select: this.feedbackSelect,
    });

    return {
      message: 'Feedback berhasil dibuat',
      data,
    };
  }

  async update(userId: number | bigint, uuid: string, dto: UpdateFeedbackDto) {
    const userBigInt = this.toBigIntUserId(userId);

    const existing = await this.feedbackModel.findFirst({
      where: {
        feedback_uuid: uuid,
        user_id: userBigInt,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Feedback tidak ditemukan');
    }

    const data = await this.feedbackModel.update({
      where: { id: existing.id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.feedback !== undefined && { feedback: dto.feedback }),
      },
      select: this.feedbackSelect,
    });

    return {
      message: 'Feedback berhasil diupdate',
      data,
    };
  }

  async findAll(userId: number | bigint, query: QueryFeedbackDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const userBigInt = this.toBigIntUserId(userId);

    const [data, total] = await Promise.all([
      this.feedbackModel.findMany({
        where: { user_id: userBigInt },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
        select: this.feedbackSelect,
      }),
      this.feedbackModel.count({
        where: { user_id: userBigInt },
      }),
    ]);

    return {
      message: 'Data feedback berhasil diambil',
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
