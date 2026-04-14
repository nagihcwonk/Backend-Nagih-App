import { Module } from '@nestjs/common';
import { FoodInsightController } from './food-insight.controller';
import { FoodInsightService } from './food-insight.service';

@Module({
  controllers: [FoodInsightController],
  providers: [FoodInsightService],
  exports: [FoodInsightService],
})
export class FoodInsightModule {}
