import { Module } from '@nestjs/common';
import { CookSelfHistoryController } from './cook-self-history.controller';
import { CookSelfHistoryService } from './cook-self-history.service';

@Module({
  controllers: [CookSelfHistoryController],
  providers: [CookSelfHistoryService]
})
export class CookSelfHistoryModule {}
