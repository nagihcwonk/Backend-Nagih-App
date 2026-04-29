import { Module } from '@nestjs/common';
import { TasteProfileController } from './taste-profile.controller';
import { TasteProfileService } from './taste-profile.service';
import { OpenaiModule } from '@/openai/openai.module';
import { TasteProfileScheduler } from './taste-profile.scheduler';
import { GooglePlacesModule } from '@/google-places/google-places.module';
import { MasterTasteProfileModule } from '@/master-taste-profile/master-taste-profile.module';

@Module({
  imports: [OpenaiModule, GooglePlacesModule, MasterTasteProfileModule],
  controllers: [TasteProfileController],
  providers: [TasteProfileService, TasteProfileScheduler],
  exports: [TasteProfileService],
})
export class TasteProfileModule {}
