import { Module } from '@nestjs/common';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { OpenaiModule } from '@/openai/openai.module';
import { TasteProfileModule } from '@/taste-profile/taste-profile.module';

@Module({
  imports: [OpenaiModule, TasteProfileModule],
  controllers: [OnboardingController],
  providers: [OnboardingService]
})
export class OnboardingModule {}
