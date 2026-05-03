import { Module } from '@nestjs/common';
import { AiChatController } from './ai-chat.controller';
import { AiChatService } from './ai-chat.service';
import { OpenaiModule } from '@/openai/openai.module';
import { GooglePlacesModule } from '@/google-places/google-places.module';

@Module({
  imports:     [OpenaiModule, GooglePlacesModule],
  controllers: [AiChatController],
  providers: [AiChatService]
})
export class AiChatModule {}
