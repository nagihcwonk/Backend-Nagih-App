import { Module } from '@nestjs/common';
import { EatOutLikeController } from './eat-out-like.controller';
import { EatOutLikeService } from './eat-out-like.service';

@Module({
  controllers: [EatOutLikeController],
  providers: [EatOutLikeService],
  exports: [EatOutLikeService],
})
export class EatOutLikeModule {}
