import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TastePaletteService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: number) {
    const profile = await this.prisma.tastePalette.findUnique({ where: { user_id: userId } });
    if (!profile) throw new NotFoundException('Taste palette belum dibuat, selesaikan onboarding dulu');
    return profile;
  }
}