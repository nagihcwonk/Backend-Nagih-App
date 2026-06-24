import { Module } from '@nestjs/common'
import { GooglePlacesModule } from '@/google-places/google-places.module'
import { RestaurantGeneratorController } from './restaurant-generator.controller'
import { RestaurantGeneratorService } from './restaurant-generator.service'
import { RestaurantGeneratorQuotaCron } from './restaurant-generator-quota.cron'

@Module({
  imports: [GooglePlacesModule],
  controllers: [RestaurantGeneratorController],
  providers: [RestaurantGeneratorService,  RestaurantGeneratorQuotaCron],
  exports: [RestaurantGeneratorService],
})
export class RestaurantGeneratorModule {}
