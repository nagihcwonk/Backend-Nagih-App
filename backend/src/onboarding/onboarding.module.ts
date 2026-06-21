import { Module } from '@nestjs/common';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { TasteProfileModule } from '@/taste-profile/taste-profile.module';
import { OpenaiOnboardingModule } from '@/openai-onboarding/openai-onboarding.module';

@Module({
  imports: [OpenaiOnboardingModule, TasteProfileModule],
  controllers: [OnboardingController],
  providers: [OnboardingService]
})
export class OnboardingModule {}
