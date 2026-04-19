import { Module } from '@nestjs/common';
import { TasteProfileController } from './taste-profile.controller';
import { TasteProfileService } from './taste-profile.service';
import { OpenaiModule } from '@/openai/openai.module';
import { TasteProfileScheduler } from './taste-profile.scheduler';

@Module({
  imports: [OpenaiModule],
  controllers: [TasteProfileController],
  providers: [TasteProfileService, TasteProfileScheduler],
  exports: [TasteProfileService],
})
export class TasteProfileModule {}
