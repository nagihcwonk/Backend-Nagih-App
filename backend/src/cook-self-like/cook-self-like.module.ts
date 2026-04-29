import { Module } from '@nestjs/common';
import { CookSelfLikeController } from './cook-self-like.controller';
import { CookSelfLikeService } from './cook-self-like.service';

@Module({
  controllers: [CookSelfLikeController],
  providers: [CookSelfLikeService]
})
export class CookSelfLikeModule {}
