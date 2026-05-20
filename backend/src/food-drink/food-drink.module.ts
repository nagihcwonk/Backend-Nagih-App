import { Module } from '@nestjs/common';
import { FoodDrinkController } from './food-drink.controller';
import { FoodDrinkService } from './food-drink.service';

@Module({
  controllers: [FoodDrinkController],
  providers: [FoodDrinkService]
})
export class FoodDrinkModule {}
