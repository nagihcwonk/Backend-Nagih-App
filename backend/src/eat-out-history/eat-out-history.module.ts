import { Module } from '@nestjs/common';
import { EatOutHistoryController } from './eat-out-history.controller';
import { EatOutHistoryService } from './eat-out-history.service';

@Module({
  controllers: [EatOutHistoryController],
  providers: [EatOutHistoryService],
  exports: [EatOutHistoryService],
})
export class EatOutHistoryModule {}
