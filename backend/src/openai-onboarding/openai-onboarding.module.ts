import { Module } from '@nestjs/common';
import { OpenaiOnboardingController } from './openai-onboarding.controller';
import { OpenaiOnboardingService } from './openai-onboarding.service';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule],
  controllers: [OpenaiOnboardingController],
  providers: [OpenaiOnboardingService],
  exports: [OpenaiOnboardingService]
})
export class OpenaiOnboardingModule {}
