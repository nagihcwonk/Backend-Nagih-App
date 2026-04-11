import { Module } from '@nestjs/common'
import { EatOutController } from './eat-out.controller'
import { EatOutService } from './eat-out.service'
 
@Module({
  controllers: [EatOutController],
  providers: [EatOutService],
  exports: [EatOutService],
})
export class EatOutModule {}