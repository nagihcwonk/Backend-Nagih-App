import { Module } from '@nestjs/common';
import { CookSelfController } from './cook-self.controller';
import { CookSelfService } from './cook-self.service';

@Module({
  controllers: [CookSelfController],
  providers: [CookSelfService],
  exports:   [CookSelfService],
})
export class CookSelfModule {}
