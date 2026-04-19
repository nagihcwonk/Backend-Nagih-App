import { Injectable, NotFoundException, ConflictException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryUserDto } from './dto/query-user.dto'
import { ChangePasswordDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto'
import * as bcrypt from 'bcryptjs'
import { BadRequestException } from '@nestjs/common'

// Field yang tidak boleh dikembalikan ke client
const excludeFields = {
  password:     true,
  refreshToken: true,
  firebase_uid: true,
}

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryUserDto) {
    const { page = 1, limit = 10, search, status } = query
    const skip = (page - 1) * limit

    const where: any = { deleted_at: null }

    if (search) {
      where.OR = [
        { name:  { contains: search } },
        { email: { contains: search } },
      ]
    }

    if (status) where.status = status

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        omit: excludeFields,
      }),
      this.prisma.user.count({ where }),
    ])

    return {
      message: 'Data user',
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async findOne(uuid: string) {
    const user = await this.prisma.user.findUnique({
      where:  { user_uuid: uuid },
      omit:   excludeFields,
      include: {
        tastePalette: true,
        onboarding:   { select: { completed: true, created_at: true } },
      },
    })
    if (!user) throw new NotFoundException('User tidak ditemukan')
    return { message: 'Detail user', data: user }
  }

  async update(uuid: string, dto: UpdateUserDto) {
    await this.findOne(uuid)

    // Cek email duplikat kalau email diupdate
    if (dto.email) {
      const existing = await this.prisma.user.findFirst({
        where: { email: dto.email, NOT: { user_uuid: uuid } }
      })
      if (existing) throw new ConflictException('Email sudah digunakan')
    }

    const data = await this.prisma.user.update({
      where: { user_uuid: uuid },
      data:  dto,
      omit:  excludeFields,
    })

    return { message: 'User berhasil diupdate', data }
  }

  async updateStatus(uuid: string, dto: UpdateUserStatusDto) {
    await this.findOne(uuid)

    const data = await this.prisma.user.update({
      where: { user_uuid: uuid },
      data:  { status: dto.status },
      omit:  excludeFields,
    })

    return { message: `Status user berhasil diubah menjadi ${dto.status}`, data }
  }

  async updateByUserId(userId: number, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User tidak ditemukan')
    return this.update(user.user_uuid, dto)
  }

  async remove(uuid: string) {
    await this.findOne(uuid)

    await this.prisma.user.update({
      where: { user_uuid: uuid },
      data:  { deleted_at: new Date() },
    })

    return { message: 'User berhasil dihapus', data: null }
  }

  async getProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where:  { id: userId },
      omit:   excludeFields,
      include: {
        tastePalette: true,
        onboarding:   { select: { completed: true, answers: true, created_at: true } },
        eatOutLikes:  { where: { is_liked: true }, select: { eat_out_id: true } },
      },
    })
    if (!user) throw new NotFoundException('User tidak ditemukan')

    return {
      message: 'Profil user',
      data: {
        ...user,
        total_likes: user.eatOutLikes.length,
        eatOutLikes: undefined,
      },
    }
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('User tidak ditemukan')
  
    // Cek apakah user pakai provider (Google/Apple) — tidak punya password
    if (user.provider) {
      throw new BadRequestException('Akun ini menggunakan login sosial, tidak bisa ganti password')
    }
  
    // Verifikasi password lama
    const isMatch = await bcrypt.compare(dto.old_password, user.password)
    if (!isMatch) throw new BadRequestException('Password lama tidak sesuai')
  
    // Cek konfirmasi password baru
    if (dto.new_password !== dto.confirm_password) {
      throw new BadRequestException('Konfirmasi password tidak cocok')
    }
  
    // Hash password baru
    const hashedPassword = await bcrypt.hash(dto.new_password, 10)
  
    await this.prisma.user.update({
      where: { id: userId },
      data:  { password: hashedPassword },
    })
  
    return { message: 'Password berhasil diubah', data: null }
  }
}