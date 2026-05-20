import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateFoodDrinkDto, UpdateFoodDrinkDto } from './dto/food-drink.dto'

@Injectable()
export class FoodDrinkService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    const data = await this.prisma.foodDrink.findMany({
      where: { deleted_at: null },
      orderBy: { created_at: 'desc' },
    })
    return { message: 'Data food & drink', data }
  }

  async findOne(uuid: string) {
    const foodDrink = await this.prisma.foodDrink.findUnique({
      where: { food_drink_uuid: uuid },
    })
    if (!foodDrink || foodDrink.deleted_at) {
      throw new NotFoundException('Food & drink tidak ditemukan')
    }
    return { message: 'Detail food & drink', data: foodDrink }
  }

  async create(dto: CreateFoodDrinkDto, imageUrl?: string) {
    const data = await this.prisma.foodDrink.create({
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) },
    })
    return { message: 'Food & drink berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateFoodDrinkDto, imageUrl?: string) {
    await this.findOne(uuid)
    const data = await this.prisma.foodDrink.update({
      where: { food_drink_uuid: uuid },
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) },
    })
    return { message: 'Food & drink berhasil diupdate', data }
  }

  async remove(uuid: string) {
    await this.findOne(uuid)
    await this.prisma.foodDrink.update({
      where: { food_drink_uuid: uuid },
      data: { deleted_at: new Date() },
    })
    return { message: 'Food & drink berhasil dihapus', data: null }
  }
}