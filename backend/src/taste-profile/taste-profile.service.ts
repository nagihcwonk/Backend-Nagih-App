import { Injectable, NotFoundException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { OpenaiService } from '../openai/openai.service'
import { GooglePlacesService } from '../google-places/google-places.service'
import { MasterTasteProfileService } from '@/master-taste-profile/master-taste-profile.service'

@Injectable()
export class TasteProfileService {
  private readonly logger = new Logger(TasteProfileService.name)

  constructor(
    private prisma:             PrismaService,
    private openai:             OpenaiService,
    private googlePlaces:       GooglePlacesService,
    private masterTasteProfile: MasterTasteProfileService,
  ) {}

  // ==================== GET REKOMENDASI ====================

  async getRecommendations(userId: number, userLat?: number, userLong?: number) {
    try {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada. Selesaikan onboarding terlebih dahulu.')
    }

    const existing = await this.prisma.tasteProfileRecommendation.findUnique({
      where: { user_id: userId },
    })

    const now = new Date()
    let rawRecommendations: any[]
    let generatedAt: Date
    let expiresAt: Date

    if (existing && existing.expires_at > now) {
      // Baca dari cache yang sudah disimpan (dari generate atau refresh)
      this.logger.log(`[getRecommendations] hit cache user ${userId}, expires: ${existing.expires_at}`)
      // Parse cache — kalau gagal (data lama tidak valid), generate ulang
      try {
        const cached = existing.recommendations
        const parsed = Array.isArray(cached)
          ? cached
          : JSON.parse(cached as string)

        // Cek apakah cache format lama (tidak ada eat_out_uuid) → regenerate
        const hasOldFormat = parsed.some((r: any) => !r.eat_out_uuid)
        if (hasOldFormat) {
          this.logger.warn(`[getRecommendations] cache format lama user ${userId}, regenerating...`)
          rawRecommendations = await this.generateForUser(userId, tastePalette)
          generatedAt = new Date()
          expiresAt   = new Date(Date.now() + 24 * 60 * 60 * 1000)
        } else {
          rawRecommendations = parsed
            .map(({ restaurants: _r, nearest_restaurant: _n, nearby_restaurants: _nb, has_nearby: _h, ...rec }: any) => rec)
          generatedAt = existing.generated_at
          expiresAt   = existing.expires_at
        }
      } catch {
        this.logger.warn(`[getRecommendations] cache corrupt user ${userId}, regenerating...`)
        rawRecommendations = await this.generateForUser(userId, tastePalette)
        generatedAt = new Date()
        expiresAt   = new Date(Date.now() + 24 * 60 * 60 * 1000)
      }
      generatedAt = existing.generated_at
      expiresAt   = existing.expires_at
    } else {
      // Generate dari master sesuai taste palette, sort by score, limit 10
      this.logger.log(`[getRecommendations] cache miss user ${userId}, existing: ${existing?.expires_at ?? 'none'}, now: ${now}`)
      rawRecommendations = await this.generateForUser(userId, tastePalette)
      generatedAt = new Date()
      expiresAt   = new Date(Date.now() + 24 * 60 * 60 * 1000)
    }

    let filteredRecommendations = await this.filterRecommendationsWithRestaurants(rawRecommendations)
    if (filteredRecommendations.length === 0) {
      this.logger.warn(`[getRecommendations] no valid restaurant-linked recommendations for user ${userId}, regenerating...`)
      rawRecommendations = await this.generateForUser(userId, tastePalette)
      filteredRecommendations = await this.filterRecommendationsWithRestaurants(rawRecommendations)
      generatedAt = new Date()
      expiresAt   = new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
    const recommendations = await this.enrichOnly(filteredRecommendations, userLat, userLong)

    // Catat ke history dengan action 'recommend' untuk tracking total rekomendasi
    const eatOutIds = await Promise.all(
      recommendations
        .filter((r: any) => r.eat_out_uuid)
        .map(async (r: any) => {
          const eatOut = await this.prisma.eatOut.findUnique({
            where:  { eat_out_uuid: r.eat_out_uuid },
            select: { id: true },
          })
          return eatOut?.id
        })
    )

    await Promise.allSettled(
      eatOutIds
        .filter(Boolean)
        .map((id: any) =>
          this.prisma.eatOutHistory.create({
            data: { user_id: userId, eat_out_id: id, action: 'recommend', mode: 'taste_profile' },
          })
        )
    )

    return {
      message: 'Rekomendasi taste profile',
      data: {
        recommendations,
        generated_at: generatedAt,
        expires_at:   expiresAt,
        has_location: !!(userLat && userLong),
      },
    }
    } catch (err: any) {
      console.error('[ERROR] getRecommendations:', err?.message, err?.stack)
      throw err
    }
  }

  async getMyProfile(userId: number) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada. Selesaikan onboarding terlebih dahulu.')
    }
    return { message: 'Taste palette user', data: tastePalette }
  }

  async forceRefresh(userId: number, userLat?: number, userLong?: number) {
    const tastePalette = await this.prisma.tastePalette.findUnique({
      where: { user_id: userId },
    })
    if (!tastePalette) {
      throw new NotFoundException('Taste palette belum ada')
    }

    const matchedMaster = await this.masterTasteProfile.findMatchingMaster({
      spicy:                 tastePalette.spicy,
      savory:                tastePalette.savory,
      bear_fruit:            tastePalette.bear_fruit,
      sweet:                 tastePalette.sweet,
      strong_odor_tolerance: tastePalette.strong_odor_tolerance,
    })

    let baseRecommendations: any[]

    if (matchedMaster && matchedMaster.eatOuts?.length > 0) {
      const allEatOuts = matchedMaster.eatOuts
        .filter((e: any) => e.eatOut?.restaurants?.some((rel: any) => rel.deleted_at === null))
        .map((e: any) => ({
          rank:         e.rank,
          match_score:  e.match_score,
          eat_out_uuid: e.eatOut.eat_out_uuid,
          name:         e.eatOut.title,
          category:     e.eatOut.category,
          type_mood:    e.eatOut.type_mood,
          eat_out_id:   e.eatOut.id.toString(),
        }))

      // Ambil juga eat out dari DB berdasarkan category yang relevan untuk variasi lebih luas
      const categories    = [...new Set(allEatOuts.map((e: any) => e.category).filter(Boolean))] as string[]
      const existingUuids = [...new Set(allEatOuts.map((e: any) => e.eat_out_uuid))] as string[]

      const extraEatOuts = await this.prisma.eatOut.findMany({
        where: {
          deleted_at:   null,
          restaurants:  { some: { deleted_at: null } },
          category:     { in: categories },
          eat_out_uuid: { notIn: existingUuids },
        },
        select: { id: true, eat_out_uuid: true, title: true, category: true, type_mood: true },
        take: 20,
      })

      const extraMapped = extraEatOuts.map((e: any) => ({
        rank:         0,
        match_score:  60,
        eat_out_uuid: e.eat_out_uuid,
        name:         e.title,
        category:     e.category,
        type_mood:    e.type_mood,
      }))

      const pool = [...allEatOuts, ...extraMapped]
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]]
      }
      baseRecommendations = pool
        .slice(0, 10)
        .map((rec: any, index: number) => {
          const { eat_out_id, ...rest } = rec
          return { ...rest, rank: index + 1 }
        })

      this.logger.log(`Total master: ${allEatOuts.length}, Extra: ${extraMapped.length}, Taken: ${baseRecommendations.length}`)
    } else {
      baseRecommendations = await this.generateForUser(userId, tastePalette)
    }

    if (!baseRecommendations || baseRecommendations.length === 0) {
      baseRecommendations = await this.generateForUser(userId, tastePalette)
    }

    const filteredRecommendations = await this.filterRecommendationsWithRestaurants(baseRecommendations)
    const enriched = await this.enrichOnly(filteredRecommendations, userLat, userLong)

    // Simpan raw (sebelum shuffle) ke cache agar setiap hit selalu re-shuffle
    await this.prisma.tasteProfileRecommendation.upsert({
      where:  { user_id: userId },
      create: {
        user_id:         userId,
        recommendations: JSON.stringify(filteredRecommendations),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        recommendations: JSON.stringify(filteredRecommendations),
        generated_at:    new Date(),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    })

    return {
      message: 'Rekomendasi berhasil diperbarui',
      data: {
        recommendations: enriched,
        generated_at:    new Date(),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        has_location:    !!(userLat && userLong),
      },
    }
  }

  // ==================== GENERATE AI ====================

  async generateForUser(userId: number, tastePalette: any, excludedUuids: Set<string> = new Set()) {
    const matchedMaster = await this.masterTasteProfile.findMatchingMaster({
      spicy:                 tastePalette.spicy,
      savory:                tastePalette.savory,
      bear_fruit:            tastePalette.bear_fruit,
      sweet:                 tastePalette.sweet,
      strong_odor_tolerance: tastePalette.strong_odor_tolerance,
    })
   
    let recommendations: any[]
   
    if (matchedMaster && matchedMaster.eatOuts?.length > 0) {
      // Sort by match_score desc, exclude liked/unliked, limit 10
      recommendations = [...matchedMaster.eatOuts]
        .filter((e: any) =>
          !excludedUuids.has(e.eatOut.eat_out_uuid) &&
          e.eatOut?.restaurants?.some((rel: any) => rel.deleted_at === null)
        )
        .sort((a: any, b: any) => b.match_score - a.match_score)
        .slice(0, 10)
        .map((e: any, index: number) => ({
          rank:         index + 1,
          match_score:  e.match_score,
          eat_out_uuid: e.eatOut.eat_out_uuid,
          name:         e.eatOut.title,
          category:     e.eatOut.category,
          type_mood:    e.eatOut.type_mood,
        }))
    }

    if (!recommendations || recommendations.length === 0) {
      // Fallback: cari dari DB berdasarkan score similarity
      this.logger.log(`[generateForUser] no master match, fallback to DB score search for user ${userId}`)
   
      const eatOuts = await this.prisma.eatOut.findMany({
        where: {
          deleted_at: null,
          restaurants: { some: { deleted_at: null } },
          ...(excludedUuids.size > 0 ? { eat_out_uuid: { notIn: [...excludedUuids] } } : {}),
        },
        select: {
          id:                    true,
          eat_out_uuid:          true,
          title:                 true,
          category:              true,
          type_mood:             true,
          score_pedas:           true,
          score_gurih:           true,
          score_berkuah:         true,
          score_manis:           true,
          score_toleransi_aroma: true,
        },
        take: 100, // ambil banyak dulu, lalu sort by score
      })
   
      // Hitung match score berdasarkan selisih score
      const scored = eatOuts.map(e => {
        const dims = [
          { val: tastePalette.spicy,                 rec: e.score_pedas,           weight: 0.25 },
          { val: tastePalette.savory,                rec: e.score_gurih,           weight: 0.25 },
          { val: tastePalette.bear_fruit,            rec: e.score_berkuah,         weight: 0.20 },
          { val: tastePalette.sweet,                 rec: e.score_manis,           weight: 0.15 },
          { val: tastePalette.strong_odor_tolerance, rec: e.score_toleransi_aroma, weight: 0.15 },
        ]
        let score = 0
        for (const dim of dims) {
          score += Math.max(0, (1 - Math.abs(dim.val - dim.rec) / 10)) * 100 * dim.weight
        }
        return { ...e, match_score: Math.round(score) }
      })
   
      recommendations = scored
        .sort((a, b) => b.match_score - a.match_score)
        .slice(0, 10)
        .map((e, index) => ({
          rank:         index + 1,
          match_score:  e.match_score,
          eat_out_uuid: e.eat_out_uuid,
          name:         e.title,
          category:     e.category,
          type_mood:    e.type_mood,
        }))
   
      this.logger.log(`[generateForUser] DB fallback found ${recommendations.length} recommendations`)
    }

    recommendations = await this.filterRecommendationsWithRestaurants(recommendations)
   
    await this.prisma.tasteProfileRecommendation.upsert({
      where:  { user_id: userId },
      create: {
        user_id:         userId,
        recommendations: JSON.stringify(recommendations),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        recommendations: JSON.stringify(recommendations),
        generated_at:    new Date(),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    })
   
    return recommendations
  }

  private buildPrompt(tastePalette: any): string {
    const tasteType = Array.isArray(tastePalette.taste_type)
      ? tastePalette.taste_type.join(', ')
      : tastePalette.taste_type

    return `
    Kamu adalah AI food recommender untuk aplikasi jajanan Indonesia bernama NAGIH.
    
    Berdasarkan profil rasa user berikut, rekomendasikan 10 makanan yang paling cocok:
    
    PROFIL RASA USER:
    - Tipe Selera: ${tasteType}
    - Level Pedas: ${tastePalette.spicy}/10
    - Level Gurih/Savory: ${tastePalette.savory}/10
    - Suka Berkuah: ${tastePalette.bear_fruit}/10
    - Level Manis: ${tastePalette.sweet}/10
    - Toleransi Aroma Kuat: ${tastePalette.strong_odor_tolerance}/10
    - Karakteristik: ${tastePalette.precision_eater ?? '-'}
    
    SUMMARY USER: ${tastePalette.summary_ai ?? '-'}
    
    Berikan 10 rekomendasi makanan Indonesia yang paling sesuai.
    Response dalam format JSON (tanpa markdown, langsung JSON):
    {
      "rekomendasi": [
        {
          "rank": 1,
          "name": "<nama makanan>",
          "category": "<kategori>",
          "tag": "<tag rasa>",
          "match_score": <0-100>,
          "reason": "<alasan 1 kalimat>",
          "type_mood": "<HARUS salah satu: lelah/santai/semangat/stress/lapar_banget/senang>",
          "score_pedas": <0-10>,
          "score_gurih": <0-10>,
          "score_berkuah": <0-10>,
          "score_manis": <0-10>,
          "score_toleransi_aroma": <0-10>
        }
      ]
    }
    `.trim()
  }

  // ==================== CRONJOB ====================

  async generateAllUsers() {
    const users = await this.prisma.tastePalette.findMany({
      where:  { deleted_at: null },
      select: { user_id: true },
    })

    let success = 0
    let failed  = 0

    for (const user of users) {
      try {
        const tastePalette = await this.prisma.tastePalette.findUnique({
          where: { user_id: user.user_id },
        })
        if (!tastePalette) continue

        await this.generateForUser(Number(user.user_id), tastePalette)
        success++
        await new Promise(resolve => setTimeout(resolve, 1000))
      } catch (error) {
        failed++
      }
    }

    return { success, failed, total: users.length }
  }

  // ==================== PRIVATE HELPERS ====================

  private async filterRecommendationsWithRestaurants(recommendations: any[]): Promise<any[]> {
    if (!Array.isArray(recommendations) || recommendations.length === 0) return []

    const eatOutUuids = [...new Set(
      recommendations
        .map((rec: any) => rec?.eat_out_uuid)
        .filter((uuid: any): uuid is string => typeof uuid === 'string' && uuid.length > 0)
    )]

    if (eatOutUuids.length === 0) return []

    const validEatOuts = await this.prisma.eatOut.findMany({
      where: {
        deleted_at:   null,
        eat_out_uuid: { in: eatOutUuids },
        restaurants:  { some: { deleted_at: null } },
      },
      select: { eat_out_uuid: true },
    })

    const validUuidSet = new Set(validEatOuts.map((eatOut: any) => eatOut.eat_out_uuid))

    return recommendations
      .filter((rec: any) => rec?.eat_out_uuid && validUuidSet.has(rec.eat_out_uuid))
      .map((rec: any, index: number) => ({
        ...rec,
        rank: index + 1,
      }))
  }

  // Enrich tanpa shuffle — untuk getRecommendations (urutan tetap)
  private async enrichOnly(
    recommendations: any[],
    userLat?: number,
    userLong?: number,
  ): Promise<any[]> {
    return Promise.all(
      recommendations.map(async (rec: any) => {
        return this.enrichSingle(rec, userLat, userLong)
      })
    )
  }

  // Enrich dengan shuffle — untuk forceRefresh (urutan random)
  private async enrichRecommendations(
    recommendations: any[],
    userLat?: number,
    userLong?: number,
  ): Promise<any[]> {
    const pool = [...recommendations]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }
    const shuffled = pool
      .slice(0, 10)
      .map((rec, index) => ({ ...rec, rank: index + 1 }))

    return Promise.all(
      shuffled.map(async (rec: any) => {
        if (!rec.eat_out_uuid) return rec

        const eatOut = await this.prisma.eatOut.findUnique({
          where: { eat_out_uuid: rec.eat_out_uuid, deleted_at: null },
          select: {
            eat_out_uuid:   true,
            restaurants: {
              select: {
                restaurant: { select: { lat: true, long: true } }
              }
            },
            title_friendly: true,
            description:    true,
            image_url:      true,
            price:          true,
            rating:         true,
          },
        })

        if (!eatOut) return rec

        // Ambil distance dari restaurant terdekat
        let distance_km: number | null = null
        if (userLat && userLong && (eatOut as any).restaurants?.length > 0) {
          const nearest = (eatOut as any).restaurants
            .map((r: any) => r.restaurant)
            .filter((r: any) => r.lat && r.long)
            .map((r: any) => this.calculateDistance(userLat, userLong, r.lat, r.long))
            .sort((a: number, b: number) => a - b)[0] ?? null
          distance_km = nearest
        }

        return {
          ...rec,
          title_friendly: eatOut.title_friendly ?? rec.title_friendly,
          description:    eatOut.description    ?? rec.description    ?? null,
          image_url:      eatOut.image_url      ?? rec.image_url,
          price:          eatOut.price          ?? rec.price,
          rating:         eatOut.rating         ?? rec.rating,
          distance_km,
        }
      })
    )
  }

  private async enrichSingle(rec: any, userLat?: number, userLong?: number): Promise<any> {
    if (!rec.eat_out_uuid) return rec

    const eatOut = await this.prisma.eatOut.findUnique({
      where: { eat_out_uuid: rec.eat_out_uuid, deleted_at: null },
      select: {
        eat_out_uuid:   true,
        title_friendly: true,
        description:    true,
        image_url:      true,
        price:          true,
        rating:         true,
        restaurants: {
          select: { restaurant: { select: { lat: true, long: true } } }
        },
      },
    })

    if (!eatOut) return rec

    let distance_km: number | null = null
    if (userLat && userLong && (eatOut as any).restaurants?.length > 0) {
      const nearest = (eatOut as any).restaurants
        .map((r: any) => r.restaurant)
        .filter((r: any) => r.lat && r.long)
        .map((r: any) => this.calculateDistance(userLat, userLong, r.lat, r.long))
        .sort((a: number, b: number) => a - b)[0] ?? null
      distance_km = nearest
    }

    return {
      ...rec,
      title_friendly: eatOut.title_friendly ?? rec.title_friendly,
      description:    eatOut.description    ?? rec.description    ?? null,
      image_url:      eatOut.image_url      ?? rec.image_url,
      price:          eatOut.price          ?? rec.price,
      rating:         eatOut.rating         ?? rec.rating,
      distance_km,
    }
  }

  /** Simpan ke cache tanpa field yang bisa berubah per-request */
  private stripForCache(recommendations: any[]): any[] {
    return recommendations.map((rec: any) => {
      const { distance_km, ...rest } = rec
      return rest
    })
  }

  // private async saveNearbyToDb(eatOutUuid: string, nearbyRestaurants: any[]) {
  //   try {
  //     const eatOut = await this.prisma.eatOut.findUnique({
  //       where: { eat_out_uuid: eatOutUuid, deleted_at: null },
  //     })
  //     if (!eatOut) return

  //     for (const r of nearbyRestaurants) {
  //       if (!r.place_id) continue

  //       let restaurantImageUrl: string | null = null
  //       if (r.photo_url) {
  //         try {
  //           restaurantImageUrl = await this.googlePlaces.downloadPhoto(r.photo_url)
  //         } catch {
  //           this.logger.warn(`Failed to download restaurant photo: ${r.name}`)
  //         }
  //       }

  //       const restaurant = await this.prisma.restaurant.upsert({
  //         where:  { google_place_id: r.place_id },
  //         create: {
  //           name:            r.name,
  //           address:         r.address         ?? '',
  //           open_hours:      r.is_open_now ? 'Buka' : 'Tutup',
  //           lat:             r.lat             ?? 0,
  //           long:            r.long            ?? 0,
  //           google_maps_url: r.google_maps_url ?? null,
  //           google_place_id: r.place_id,
  //           rating:          r.rating          ?? 0,
  //           image_url:       restaurantImageUrl,
  //         },
  //         update: {
  //           open_hours:      r.is_open_now ? 'Buka' : 'Tutup',
  //           rating:          r.rating ?? 0,
  //           google_maps_url: r.google_maps_url,
  //           ...(restaurantImageUrl ? { image_url: restaurantImageUrl } : {}),
  //         },
  //       })

  //       const updateData: any = {}
  //       if (!eatOut.image_url) {
  //         const savedPath = await this.googlePlaces.searchAndDownloadPhoto(eatOut.title)
  //         if (savedPath) updateData.image_url = savedPath
  //       }
  //       if (r.price_level !== null && r.price_level !== undefined && eatOut.price === 0) {
  //         const priceMap: Record<number, number> = { 0: 0, 1: 25000, 2: 75000, 3: 200000, 4: 500000 }
  //         updateData.price = priceMap[r.price_level] ?? 0
  //       }
  //       if (r.rating && r.rating > 0 && eatOut.rating === 0) {
  //         updateData.rating = r.rating
  //       }
  //       if (Object.keys(updateData).length > 0) {
  //         await this.prisma.eatOut.update({
  //           where: { id: eatOut.id },
  //           data:  updateData,
  //         })
  //       }

  //       await this.prisma.eatOutRestaurant.upsert({
  //         where: {
  //           eat_out_id_restaurant_id: {
  //             eat_out_id:    eatOut.id,
  //             restaurant_id: restaurant.id,
  //           },
  //         },
  //         create: { eat_out_id: eatOut.id, restaurant_id: restaurant.id },
  //         update: {},
  //       })
  //     }
  //   } catch (error) {
  //     this.logger.error(`Failed to save nearby for ${eatOutUuid}:`, error)
  //   }
  // }

  private calculateDistance(lat1: number, long1: number, lat2: number, long2: number): number {
    const R    = 6371
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (long2 - long1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
  }
}
