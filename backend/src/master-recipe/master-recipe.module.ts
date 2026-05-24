import { Module } from '@nestjs/common';
import { MasterRecipeController } from './master-recipe.controller';
import { MasterRecipeService } from './master-recipe.service';

@Module({
  controllers: [MasterRecipeController],
  providers: [MasterRecipeService]
})
export class MasterRecipeModule {}
