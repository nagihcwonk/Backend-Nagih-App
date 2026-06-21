import { Body, Controller, Post } from '@nestjs/common';
import { OpenaiOnboardingService } from './openai-onboarding.service';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { ChatDto } from './dto/chat.dto';

@Controller('openai-onboarding')
export class OpenaiOnboardingController {
  constructor(private readonly openaionboardingService: OpenaiOnboardingService) {}

  @Post('chat')
  @ApiExcludeEndpoint()
  async chat(@Body() body: ChatDto) {
    const result = await this.openaionboardingService.chat(body.prompt);
    return { reply: result };
  }
}
