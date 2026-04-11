import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateRestaurantDto, UpdateRestaurantDto } from './dto/restaurant.dto'
import { QueryRestaurantDto } from './dto/query-restaurant.dto'

@Injectable()
export class RestaurantService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryRestaurantDto) {
    const { page = 1, limit = 10, search } = query
    const skip = (page - 1) * limit

    const where: any = { deleted_at: null }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [data, total] = await Promise.all([
      this.prisma.restaurant.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.restaurant.count({ where }),
    ])

    return {
      message: 'Data restoran',
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      }
    }
  }

  async findOne(uuid: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { restaurant_uuid: uuid },
    })
    if (!restaurant) throw new NotFoundException('Restoran tidak ditemukan')
    return { message: 'Detail restoran', data: restaurant }
  }

  async create(dto: CreateRestaurantDto, imageUrl?: string) {
    const data = await this.prisma.restaurant.create({
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) }
    })
    return { message: 'Restoran berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateRestaurantDto, imageUrl?: string) {
    await this.findOne(uuid)
    const data = await this.prisma.restaurant.update({
      where: { restaurant_uuid: uuid },
      data: { ...dto, ...(imageUrl && { image_url: imageUrl }) }
    })
    return { message: 'Restoran berhasil diupdate', data }
  }

  async remove(uuid: string) {
    await this.findOne(uuid)
    await this.prisma.restaurant.update({
      where: { restaurant_uuid: uuid },
      data: { deleted_at: new Date() }
    })
    return { message: 'Restoran berhasil dihapus', data: null }
  }
}