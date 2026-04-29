import { Module } from '@nestjs/common';
import { MasterTasteProfileController } from './master-taste-profile.controller';
import { MasterTasteProfileService } from './master-taste-profile.service';

@Module({
  controllers: [MasterTasteProfileController],
  providers: [MasterTasteProfileService],
  exports:     [MasterTasteProfileService],
})
export class MasterTasteProfileModule {}
