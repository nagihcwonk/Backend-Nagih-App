import { Module } from '@nestjs/common';
import { TastePaletteController } from './taste-palette.controller';
import { TastePaletteService } from './taste-palette.service';

@Module({
  controllers: [TastePaletteController],
  providers: [TastePaletteService]
})
export class TastePaletteModule {}
