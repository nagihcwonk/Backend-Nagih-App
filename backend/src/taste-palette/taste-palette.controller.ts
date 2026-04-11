import { Controller, Get, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TastePaletteService } from './taste-palette.service';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Taste Palette')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('api/taste-palette')
export class TastePaletteController {
  constructor(private readonly tastePaletteService: TastePaletteService) {}

  @Get('my-profile')
  @ApiOperation({ summary: 'Get taste palette profile user' })
  getMyProfile(@Req() req: any) {
    return this.tastePaletteService.getProfile(req.user.id);
  }
}