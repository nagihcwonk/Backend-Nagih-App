import { Controller, Get, Post, Body, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OnboardingService } from './onboarding.service';
import { SubmitOnboardingDto } from './dto/onboarding.dto';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Onboarding')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('api/onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get('questions')
  @ApiOperation({ summary: 'Get 10 pertanyaan onboarding' })
  getQuestions() {
    return this.onboardingService.getQuestions();
  }

  @Post('submit')
  @ApiOperation({ summary: 'Submit jawaban & kalibrasi AI' })
  submit(@Req() req: any, @Body() dto: SubmitOnboardingDto) {
    return this.onboardingService.submitOnboarding(req.user.id, dto);
  }

  @Post('reset')
  @ApiOperation({ summary: 'Reset onboarding untuk mengulang dari awal' })
  reset(@Req() req: any) {
    return this.onboardingService.resetOnboarding(req.user.id)
  }
}