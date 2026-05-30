import { Injectable, NotFoundException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import {
  CreateMasterTasteProfileDto,
  UpdateMasterTasteProfileDto,
  QueryMasterTasteProfileDto,
} from './dto/master-taste-profile.dto'

@Injectable()
export class MasterTasteProfileService {
  private readonly logger = new Logger(MasterTasteProfileService.name)

  constructor(private prisma: PrismaService) {}

  // ==================== CRUD ====================

  async findAll(query: QueryMasterTasteProfileDto) {
    const { page = 1, limit = 10, search, source } = query
    const skip = (page - 1) * limit

    const where: any = { deleted_at: null }
    if (search) where.name = { contains: search }
    if (source) where.source = source

    const [data, total] = await Promise.all([
      this.prisma.masterTasteProfiles.findMany({
        where,
        skip,
        take:    limit,
        orderBy: { created_at: 'desc' },
        include: {
          eatOuts: {
            orderBy: { rank: 'asc' },
            include: {
              eatOut: {
                include: {
                  restaurants: { include: { restaurant: true } }
                }
              }
            }
          }
        }
      }),
      this.prisma.masterTasteProfiles.count({ where }),
    ])

    return {
      message: 'Data master taste profile',
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async findOne(uuid: string) {
    const data = await this.prisma.masterTasteProfiles.findUnique({
      where: { master_uuid: uuid },
      include: {
        eatOuts: {
          orderBy: { rank: 'asc' },
          include: {
            eatOut: {
              include: {
                restaurants: { include: { restaurant: true } }
              }
            }
          }
        }
      }
    })
    if (!data) throw new NotFoundException('Master taste profile tidak ditemukan')
    return { message: 'Detail master taste profile', data }
  }

  async create(dto: CreateMasterTasteProfileDto) {
    const data = await this.prisma.masterTasteProfiles.create({
      data: {
        name:        dto.name,
        description: dto.description,
        spicy:       dto.spicy,
        savory:      dto.savory,
        bear_fruit:  dto.bear_fruit,
        sweet:       dto.sweet,
        strong_odor: dto.strong_odor,
        tolerance:   dto.tolerance ?? 2.0,
        is_active:   dto.is_active ?? true,
        source:      'manual',
      },
    })
    return { message: 'Master taste profile berhasil ditambahkan', data }
  }

  async update(uuid: string, dto: UpdateMasterTasteProfileDto) {
    await this.findOne(uuid)
    const { recommendations, ...rest } = dto as any

    const data = await this.prisma.masterTasteProfiles.update({
      where: { master_uuid: uuid },
      data:  rest,
    })

    // Update relasi EatOut kalau ada recommendations
    if (recommendations && Array.isArray(recommendations)) {
      await this.syncEatOuts(data.id, recommendations)
    }

    return { message: 'Master taste profile berhasil diupdate', data }
  }

  async remove(uuid: string) {
    await this.findOne(uuid)
    await this.prisma.masterTasteProfiles.update({
      where: { master_uuid: uuid },
      data:  { deleted_at: new Date() },
    })
    return { message: 'Master taste profile berhasil dihapus', data: null }
  }

  // ==================== SYNC EAT OUTS ====================

  async syncEatOuts(masterProfileId: bigint, recommendations: any[]) {
    const synced: any[] = []
  
    for (const rec of recommendations) {
      try {
        // 1. Cari atau buat EatOut
        const eatOut = await this.findOrCreateEatOut(rec)
  
        // 2. Kalau ada info restoran → simpan ke Restaurant
        if (rec.nearest_restaurant) {
          await this.findOrCreateRestaurant(eatOut.id, rec.nearest_restaurant)
        }
  
        // 3. Relasikan Master → EatOut
        await this.prisma.masterTasteProfileEatOut.upsert({
          where: {
            master_taste_profile_id_eat_out_id: {
              master_taste_profile_id: masterProfileId,
              eat_out_id:              eatOut.id,
            },
          },
          create: {
            master_taste_profile_id: masterProfileId,
            eat_out_id:              eatOut.id,
            rank:                    rec.rank       ?? 0,
            match_score:             rec.match_score ?? 0,
          },
          update: {
            rank:        rec.rank        ?? 0,
            match_score: rec.match_score ?? 0,
          },
        })
  
        // 4. Tambah eat_out_uuid ke rekomendasi 👈
        synced.push({
          ...rec,
          eat_out_uuid: eatOut.eat_out_uuid,
        })
      } catch (error) {
        this.logger.error(`Failed to sync eat out ${rec.name}:`, error)
        synced.push(rec) // tetap push meski error
      }
    }
  
    return synced // 👈 return synced recommendations
  }

  private async findOrCreateEatOut(rec: any) {
    const existing = await this.prisma.eatOut.findFirst({
      where: { title: rec.name, deleted_at: null },
    })
  
    if (existing) {
      // Update image_url kalau masih null dan rec punya image
      if (!existing.image_url && rec.image_url) {
        await this.prisma.eatOut.update({
          where: { id: existing.id },
          data:  { image_url: rec.image_url },
        })
      }
      return existing
    }
  
    return this.prisma.eatOut.create({
      data: {
        title:                 rec.name         ?? 'Makanan',
        title_friendly:        (rec.reason ?? rec.name ?? '').substring(0, 255),
        category:              rec.category     ?? 'Lainnya',
        type_mood:             this.normalizeTypeMood(rec.type_mood),
        price:                 0,
        rating:                0,
        is_halal:              true,
        image_url:             rec.image_url    ?? null,  // 👈 tambah ini
        score_pedas:           rec.score_pedas           ?? 0,
        score_gurih:           rec.score_gurih           ?? 0,
        score_berkuah:         rec.score_berkuah         ?? 0,
        score_manis:           rec.score_manis           ?? 0,
        score_toleransi_aroma: rec.score_toleransi_aroma ?? 0,
      },
    })
  }

  private async findOrCreateRestaurant(eatOutId: bigint, restaurantData: any) {
    if (!restaurantData?.name) return

    // Cari by place_id dulu (unik dari Google Places)
    let restaurant = restaurantData.place_id
      ? await this.prisma.restaurant.findFirst({
          where: { google_place_id: restaurantData.place_id },
        })
      : null

    // Kalau tidak ada, cari by nama
    if (!restaurant) {
      restaurant = await this.prisma.restaurant.findFirst({
        where: { name: restaurantData.name, deleted_at: null },
      })
    }

    // Buat baru kalau belum ada
    if (!restaurant) {
      restaurant = await this.prisma.restaurant.create({
        data: {
          name:            restaurantData.name,
          address:         restaurantData.address    ?? '',
          open_hours:      restaurantData.is_open_now ? 'Buka' : 'Tutup',
          lat:             restaurantData.lat         ?? 0,
          long:            restaurantData.long        ?? 0,
          google_maps_url: restaurantData.google_maps_url ?? null,
          google_place_id: restaurantData.place_id   ?? null,
          rating:          restaurantData.rating      ?? 0,
        },
      })
    } else {
      // Update info terbaru dari Google Places
      await this.prisma.restaurant.update({
        where: { id: restaurant.id },
        data: {
          google_maps_url: restaurantData.google_maps_url ?? restaurant.google_maps_url,
          open_hours:      restaurantData.is_open_now ? 'Buka' : restaurant.open_hours,
          rating:          restaurantData.rating ?? restaurant.rating,
        },
      })
    }

    // Relasikan EatOut → Restaurant
    await this.prisma.eatOutRestaurant.upsert({
      where: {
        eat_out_id_restaurant_id: {
          eat_out_id:    eatOutId,
          restaurant_id: restaurant.id,
        },
      },
      create: { eat_out_id: eatOutId, restaurant_id: restaurant.id },
      update: {},
    })
  }

  // ==================== MATCHING ====================

  async findMatchingMaster(tastePalette: {
    spicy:                 number
    savory:                number
    bear_fruit:            number
    sweet:                 number
    strong_odor_tolerance: number
  }): Promise<any | null> {
    const masters = await this.prisma.masterTasteProfiles.findMany({
      where: { deleted_at: null, is_active: true },
      include: {
        eatOuts: {
          orderBy: { rank: 'asc' },
          include: {
            eatOut: {
              include: {
                restaurants: { include: { restaurant: true } }
              }
            }
          }
        }
      }
    })
   
    if (masters.length === 0) return null
   
    const scored = masters
      .map(master => ({
        master,
        score: this.calculateSimilarity(tastePalette, master),
      }))
      .filter(s => s.score >= 70)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3) // Ambil top 3 master yang mirip
   
    if (scored.length === 0) return null
   
    this.logger.log(
      `Matched ${scored.length} masters: ${scored.map(s => `${s.master.name} (${s.score.toFixed(1)}%)`).join(', ')}`
    )
   
    if (scored.length === 1) return scored[0].master
   
    // Gabungkan eatOuts dari semua master yang cocok, dedupe by eat_out_uuid
    const seen    = new Set<string>()
    const merged  = { ...scored[0].master, eatOuts: [] as any[] }
   
    for (const { master } of scored) {
      for (const eatOutRel of master.eatOuts) {
        const uuid = eatOutRel.eatOut?.eat_out_uuid
        if (uuid && !seen.has(uuid)) {
          seen.add(uuid)
          merged.eatOuts.push(eatOutRel)
        }
      }
    }
   
    this.logger.log(`Merged pool size: ${merged.eatOuts.length} eat outs`)
    return merged
  }
  

  private calculateSimilarity(palette: any, master: any): number {
    const tolerance = master.tolerance ?? 2.0

    const dims = [
      { val: palette.spicy,                 center: master.spicy,      weight: 0.25 },
      { val: palette.savory,                center: master.savory,     weight: 0.25 },
      { val: palette.bear_fruit,            center: master.bear_fruit, weight: 0.20 },
      { val: palette.sweet,                 center: master.sweet,      weight: 0.15 },
      { val: palette.strong_odor_tolerance, center: master.strong_odor, weight: 0.15 },
    ]

    let totalScore = 0
    for (const dim of dims) {
      const diff     = Math.abs(dim.val - dim.center)
      const dimScore = diff <= tolerance
        ? (1 - diff / tolerance) * 100
        : Math.max(0, (1 - diff / 10) * 50)
      totalScore += dimScore * dim.weight
    }

    return totalScore
  }

  // ==================== SAVE FROM AI ====================

  async saveFromAI(params: {
    name:            string
    spicy:           number
    savory:          number
    bear_fruit:      number
    sweet:           number
    strong_odor:     number
    recommendations: any[] // sudah include nearest_restaurant dari Google Places
  }) {
    // Cek similarity
    const existing = await this.findMatchingMaster({
      spicy:                 params.spicy,
      savory:                params.savory,
      bear_fruit:            params.bear_fruit,
      sweet:                 params.sweet,
      strong_odor_tolerance: params.strong_odor,
    })

    let master: any

    if (existing) {
      const similarity = this.calculateSimilarity(
        {
          spicy:                 params.spicy,
          savory:                params.savory,
          bear_fruit:            params.bear_fruit,
          sweet:                 params.sweet,
          strong_odor_tolerance: params.strong_odor,
        },
        existing,
      )

      if (similarity >= 90) {
        // Update EatOuts saja
        master = existing
        this.logger.log(`Updating existing master: ${existing.name}`)
      } else {
        master = await this.createMasterFromAI(params)
      }
    } else {
      master = await this.createMasterFromAI(params)
    }

    // Sync semua EatOut + Restaurant
    let syncedRecommendations = params.recommendations
    if (params.recommendations?.length) {
      syncedRecommendations = await this.syncEatOuts(master.id, params.recommendations)
    }


    return { master, recommendations: syncedRecommendations }
  }

  private async createMasterFromAI(params: any) {
    return this.prisma.masterTasteProfiles.create({
      data: {
        name:        params.name,
        spicy:       params.spicy,
        savory:      params.savory,
        bear_fruit:  params.bear_fruit,
        sweet:       params.sweet,
        strong_odor: params.strong_odor,
        tolerance:   2.0,
        is_active:   true,
        source:      'ai_generated',
      },
    })
  }

  private normalizeTypeMood(typeMood: string): string {
    const valid = ['lelah', 'santai', 'semangat', 'stress', 'lapar_banget', 'senang']
    
    if (!typeMood) return 'santai'
    
    const lower = typeMood.toLowerCase().trim()
    
    // Kalau sudah valid langsung return
    if (valid.includes(lower)) return lower
    
    // Map nilai tidak valid ke yang paling dekat
    if (lower.includes('lelah') || lower.includes('tired') || lower.includes('cape')) return 'lelah'
    if (lower.includes('stress') || lower.includes('sedih'))                           return 'stress'
    if (lower.includes('semangat') || lower.includes('happy') || lower.includes('energi')) return 'semangat'
    if (lower.includes('senang') || lower.includes('gembira') || lower.includes('bahagia')) return 'senang'
    if (lower.includes('lapar') || lower.includes('hungry'))                            return 'lapar_banget'
    
    // Default
    return 'santai'
  }

  // ==================== GET REKOMENDASI PER MASTER ====================

  async getRecommendationsByMaster(masterUuid: string) {
    const master = await this.prisma.masterTasteProfiles.findUnique({
      where: { master_uuid: masterUuid },
      include: {
        eatOuts: {
          orderBy: { rank: 'asc' },
          include: {
            eatOut: {
              include: {
                restaurants: { include: { restaurant: true } }
              }
            }
          }
        }
      }
    })

    if (!master) throw new NotFoundException('Master taste profile tidak ditemukan')

    return {
      message: 'Rekomendasi master taste profile',
      data:    master.eatOuts.map(e => ({
        rank:        e.rank,
        match_score: e.match_score,
        ...e.eatOut,
      }))
    }
  }
}