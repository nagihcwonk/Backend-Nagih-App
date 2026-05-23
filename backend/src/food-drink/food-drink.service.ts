import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateFoodDrinkDto, UpdateFoodDrinkDto } from './dto/food-drink.dto'

@Injectable()
export class FoodDrinkService {
  constructor(private prisma: PrismaService) {}

  private getImageUrl(imagePath: string | null): string | null {
    if (!imagePath) return null
    const baseUrl = process.env.APP_URL ?? 'http://localhost:3000'
    return `${baseUrl}${imagePath}`
  }

  private formatData(item: any) {
    return {
      ...item,
      image_url: item.image_url,
      link_image_url: this.getImageUrl(item.image_url)
    }
  }

  async findAll() {
    const data = await this.prisma.foodDrink.findMany({
      where: { deleted_at: null },
      orderBy: { created_at: 'desc' },
    })
    return { message: 'Data food & drink', data: data.map(this.formatData.bind(this)) }
  }

  async findOne(uuid: string) {
    const foodDrink = await this.prisma.foodDrink.findUnique({
      where: { food_drink_uuid: uuid },
    })
    if (!foodDrink || foodDrink.deleted_at) {
      throw new NotFoundException('Food & drink tidak ditemukan')
    }
    return { message: 'Detail food & drink', data: this.formatData(foodDrink) }
  }

  async create(dto: CreateFoodDrinkDto, imageUrl?: string) {
    const data = await this.prisma.foodDrink.create({
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) },
    })
    return { message: 'Food & drink berhasil ditambahkan', data: this.formatData(data) }
  }

  async update(uuid: string, dto: UpdateFoodDrinkDto, imageUrl?: string) {
    await this.findOne(uuid)
    const data = await this.prisma.foodDrink.update({
      where: { food_drink_uuid: uuid },
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) },
    })
    return { message: 'Food & drink berhasil diupdate', data: this.formatData(data) }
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