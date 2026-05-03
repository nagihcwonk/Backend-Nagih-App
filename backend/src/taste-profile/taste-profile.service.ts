import { Injectable, NotFoundException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { OpenaiService } from '../openai/openai.service'
import { GooglePlacesService } from '../google-places/google-places.service'
import { MasterTasteProfileService } from '@/master-taste-profile/master-taste-profile.service'

@Injectable()
export class TasteProfileService {
  private readonly logger = new Logger(TasteProfileService.name)

  constructor(
    private prisma:        PrismaService,
    private openai:        OpenaiService,
    private googlePlaces:  GooglePlacesService,
    private masterTasteProfile:  MasterTasteProfileService,
  ) {}

  // ==================== GET REKOMENDASI + NEARBY RESTAURANT ====================

  async getRecommendations(userId: number, userLat?: number, userLong?: number) {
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
    let recommendations: any[]
  
    if (existing && existing.expires_at > now) {
      recommendations = existing.recommendations as any[]
    
      // Enrich cache dengan eat_out_uuid + data EatOut
      recommendations = await Promise.all(
        recommendations.map(async (rec: any) => {
          // Cari EatOut by uuid atau title
          const eatOut = rec.eat_out_uuid
            ? await this.prisma.eatOut.findUnique({
                where: { eat_out_uuid: rec.eat_out_uuid, deleted_at: null },
                select: {
                  eat_out_uuid:   true,
                  title_friendly: true,
                  image_url:      true,
                  price:          true,
                  rating:         true,
                },
              })
            : await this.prisma.eatOut.findFirst({
                where: { title: rec.name, deleted_at: null },
                select: {
                  eat_out_uuid:   true,
                  title_friendly: true,
                  image_url:      true,
                  price:          true,
                  rating:         true,
                },
              })
    
          return {
            ...rec,
            eat_out_uuid:   eatOut?.eat_out_uuid   ?? rec.eat_out_uuid ?? null,
            title_friendly: eatOut?.title_friendly ?? null,
            image_url:      eatOut?.image_url      ?? null,
            price:          eatOut?.price          ?? 0,
            rating:         eatOut?.rating         ?? 0,
          }
        })
      )
    
      // Update cache
      await this.prisma.tasteProfileRecommendation.update({
        where: { user_id: userId },
        data:  { recommendations },
      })
    } else {
      recommendations = await this.generateForUser(userId, tastePalette)
    }
  
    // Enrichment kalau ada koordinat
    if (userLat && userLong) {
      recommendations = await this.enrichWithNearbyRestaurants(
        recommendations,
        userLat,
        userLong,
      )
    }
  
    return {
      message: 'Rekomendasi taste profile',
      data: {
        recommendations,
        generated_at: existing?.generated_at ?? new Date(),
        expires_at:   existing?.expires_at   ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
        has_location: !!(userLat && userLong),
      },
    }
  }

  private async enrichWithNearbyRestaurants(
    recommendations: any[],
    userLat:  number,
    userLong: number,
  ): Promise<any[]> {
    const results: any[] = []
  
    for (let i = 0; i < recommendations.length; i += 3) {
      const batch = recommendations.slice(i, i + 3)
  
      const enriched = await Promise.all(
        batch.map(async (rec: any) => {
          // Ambil data EatOut terbaru dari DB
          const eatOut = rec.eat_out_uuid
            ? await this.prisma.eatOut.findUnique({
                where: { eat_out_uuid: rec.eat_out_uuid, deleted_at: null },
                select: {
                  eat_out_uuid:   true,
                  title_friendly: true,
                  image_url:      true,
                  price:          true,
                  rating:         true,
                },
              })
            : await this.prisma.eatOut.findFirst({
                where: { title: rec.name, deleted_at: null },
                select: {
                  eat_out_uuid:   true,
                  title_friendly: true,
                  image_url:      true,
                  price:          true,
                  rating:         true,
                },
              })
        
          // Skip kalau lat/long 0
          if (!userLat || !userLong) {
            return {
              ...rec,
              eat_out_uuid:   eatOut?.eat_out_uuid   ?? rec.eat_out_uuid ?? null,
              title_friendly: eatOut?.title_friendly ?? null,
              image_url:      eatOut?.image_url      ?? null,
              price:          eatOut?.price          ?? 0,
              rating:         eatOut?.rating         ?? 0,
              nearest_restaurant: null,
              nearby_restaurants: [],
              has_nearby:         false,
            }
          }
        
          const nearby = await this.googlePlaces.findNearbyRestaurants(
            rec.name,
            userLat,
            userLong,
            2000,
          )
        
          const eatOutUuid = eatOut?.eat_out_uuid ?? rec.eat_out_uuid
          if (nearby.length > 0 && eatOutUuid) {
            await this.saveNearbyToDb(eatOutUuid, nearby)
          } else if (nearby.length > 0 && rec.name) {
            const found = await this.prisma.eatOut.findFirst({
              where: { title: rec.name, deleted_at: null },
            })
            if (found) await this.saveNearbyToDb(found.eat_out_uuid, nearby)
          }
        
          return {
            ...rec,
            eat_out_uuid:   eatOut?.eat_out_uuid   ?? rec.eat_out_uuid ?? null,
            title_friendly: eatOut?.title_friendly ?? null,
            image_url:      eatOut?.image_url      ?? null,
            price:          eatOut?.price          ?? 0,
            rating:         eatOut?.rating         ?? 0,
            nearest_restaurant: nearby[0] ?? null,
            nearby_restaurants: nearby.slice(0, 3),
            has_nearby:         nearby.length > 0,
          }
        })
      )
  
      results.push(...enriched)
    }
  
    return results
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
  
    const recommendations = await this.generateForUser(userId, tastePalette)
  
    let enriched = recommendations
    if (userLat && userLong) {
      enriched = await this.enrichWithNearbyRestaurants(recommendations, userLat, userLong)
    }
  
    // Download foto untuk EatOut yang belum punya image_url
    await this.downloadMissingPhotos(enriched)
  
    // Update cache dengan data terbaru (termasuk image_url yang baru)
    const updatedEnriched = await Promise.all(
      enriched.map(async (rec: any) => {
        if (rec.eat_out_uuid) {
          const eatOut = await this.prisma.eatOut.findUnique({
            where:  { eat_out_uuid: rec.eat_out_uuid },
            select: { image_url: true, price: true, rating: true, title_friendly: true },
          })
          return { ...rec, ...eatOut }
        }
        return rec
      })
    )
  
    return {
      message: 'Rekomendasi berhasil diperbarui',
      data: {
        recommendations: updatedEnriched,
        generated_at:    new Date(),
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
        has_location:    !!(userLat && userLong),
      },
    }
  }

  // ==================== GENERATE AI ====================

  async generateForUser(userId: number, tastePalette: any) {
    this.logger.log(`Generating recommendations for user ${userId}`)
  
    // 1. Cek master taste profile dulu
    const matchedMaster = await this.masterTasteProfile.findMatchingMaster({
      spicy:                 tastePalette.spicy,
      savory:                tastePalette.savory,
      bear_fruit:            tastePalette.bear_fruit,
      sweet:                 tastePalette.sweet,
      strong_odor_tolerance: tastePalette.strong_odor_tolerance,
    })
  
    let recommendations: any[]
  
    if (matchedMaster && matchedMaster.eatOuts?.length > 0) {
      // Ada master yang cocok → ambil EatOut dari relasi, tidak hit AI
      this.logger.log(`Using master for user ${userId}: ${matchedMaster.name}`)
      recommendations = matchedMaster.eatOuts
        .sort((a: any, b: any) => a.rank - b.rank)
        .map((e: any) => ({
          rank:         e.rank,
          match_score:  e.match_score,
          eat_out_uuid: e.eatOut.eat_out_uuid, // ✅ dari relasi DB
          name:         e.eatOut.title,
          category:     e.eatOut.category,
          type_mood:    e.eatOut.type_mood,
          restaurants:  e.eatOut.restaurants?.map((r: any) => ({
            name:            r.restaurant.name,
            address:         r.restaurant.address,
            lat:             r.restaurant.lat,
            long:            r.restaurant.long,
            google_maps_url: r.restaurant.google_maps_url,
            rating:          r.restaurant.rating,
          })) ?? [],
        }))
    } else {
      // Tidak ada master → generate dari AI
      const prompt = this.buildPrompt(tastePalette)
  
      try {
        const raw    = await this.openai.chat(prompt)
        const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
        const aiRecs = parsed.rekomendasi
  
        // Enrich dengan nearby restaurant dari Google Places
        const enriched = await this.enrichWithNearbyRestaurants(
          aiRecs, 0, 0,
        ).catch(() => aiRecs)
  
        const tasteType = Array.isArray(tastePalette.taste_type)
          ? tastePalette.taste_type.join(', ')
          : tastePalette.taste_type
  
        // Simpan ke master → dapat rekomendasi dengan eat_out_uuid
        const result = await this.masterTasteProfile.saveFromAI({
          name:            tasteType || `Profil AI`,
          spicy:           tastePalette.spicy,
          savory:          tastePalette.savory,
          bear_fruit:      tastePalette.bear_fruit,
          sweet:           tastePalette.sweet,
          strong_odor:     tastePalette.strong_odor_tolerance,
          recommendations: enriched,
        })
  
        // Pakai recommendations yang sudah include eat_out_uuid dari syncEatOuts
        recommendations = result.recommendations ?? enriched
      } catch (error) {
        this.logger.error(`AI generation failed for user ${userId}:`, error)
        recommendations = []
      }
    }
  
    // Simpan ke TasteProfileRecommendation user
    await this.prisma.tasteProfileRecommendation.upsert({
      where:  { user_id: userId },
      create: {
        user_id:         userId,
        recommendations,
        expires_at:      new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        recommendations,
        generated_at: new Date(),
        expires_at:   new Date(Date.now() + 24 * 60 * 60 * 1000),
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
    this.logger.log('🕒 Starting daily taste profile generation...')
  
    // Default koordinat Jakarta Pusat
    const defaultLat  = -6.2088
    const defaultLong = 106.8456
  
    const users = await this.prisma.tastePalette.findMany({
      where:  { deleted_at: null },
      select: { user_id: true },
    })
  
    this.logger.log(`Found ${users.length} users to process`)
  
    let success = 0
    let failed  = 0
  
    for (const user of users) {
      try {
        const tastePalette = await this.prisma.tastePalette.findUnique({
          where: { user_id: user.user_id },
        })
        if (!tastePalette) continue
  
        await this.generateForUser(Number(user.user_id), tastePalette)
  
        // Enrich dengan koordinat default Jakarta
        const existing = await this.prisma.tasteProfileRecommendation.findUnique({
          where: { user_id: user.user_id },
        })
        if (existing) {
          const enriched = await this.enrichWithNearbyRestaurants(
            existing.recommendations as any[],
            defaultLat,
            defaultLong,
          )
          await this.prisma.tasteProfileRecommendation.update({
            where: { user_id: user.user_id },
            data:  { recommendations: enriched },
          })
        }
  
        success++
        await new Promise(resolve => setTimeout(resolve, 1000))
      } catch (error) {
        this.logger.error(`Failed for user ${user.user_id}:`, error)
        failed++
      }
    }
  
    this.logger.log(`✅ Done: ${success} success, ${failed} failed`)
    return { success, failed, total: users.length }
  }

  private async saveNearbyToDb(eatOutUuid: string, nearbyRestaurants: any[]) {
    try {
      const eatOut = await this.prisma.eatOut.findUnique({
        where: { eat_out_uuid: eatOutUuid, deleted_at: null },
      })
      if (!eatOut) return
  
      for (const r of nearbyRestaurants) {
        if (!r.place_id) continue
  
        // Download foto restaurant kalau ada photo_url dari Google Places
        let restaurantImageUrl: string | null = null
        if (r.photo_url) {
          try {
            restaurantImageUrl = await this.googlePlaces.downloadPhoto(r.photo_url)
          } catch {
            this.logger.warn(`Failed to download restaurant photo: ${r.name}`)
          }
        }
  
        const restaurant = await this.prisma.restaurant.upsert({
          where:  { google_place_id: r.place_id },
          create: {
            name:            r.name,
            address:         r.address         ?? '',
            open_hours:      r.is_open_now ? 'Buka' : 'Tutup',
            lat:             r.lat             ?? 0,
            long:            r.long            ?? 0,
            google_maps_url: r.google_maps_url ?? null,
            google_place_id: r.place_id,
            rating:          r.rating          ?? 0,
            image_url:       restaurantImageUrl, // 👈 foto restaurant
          },
          update: {
            open_hours:      r.is_open_now ? 'Buka' : 'Tutup',
            rating:          r.rating ?? 0,
            google_maps_url: r.google_maps_url,
            // Update image_url hanya kalau belum ada
            ...(restaurantImageUrl ? { image_url: restaurantImageUrl } : {}),
          },
        })
  
        // Update EatOut price dan image
        const updateData: any = {}
        if (!eatOut.image_url) {
          const savedPath = await this.googlePlaces.searchAndDownloadPhoto(eatOut.title)
          if (savedPath) updateData.image_url = savedPath
        }
        if (r.price_level !== null && r.price_level !== undefined && eatOut.price === 0) {
          const priceMap: Record<number, number> = { 0: 0, 1: 25000, 2: 75000, 3: 200000, 4: 500000 }
          updateData.price = priceMap[r.price_level] ?? 0
        }
        if (r.rating && r.rating > 0 && eatOut.rating === 0) {
          updateData.rating = r.rating
        }
        if (Object.keys(updateData).length > 0) {
          await this.prisma.eatOut.update({
            where: { id: eatOut.id },
            data:  updateData,
          })
        }
  
        await this.prisma.eatOutRestaurant.upsert({
          where: {
            eat_out_id_restaurant_id: {
              eat_out_id:    eatOut.id,
              restaurant_id: restaurant.id,
            },
          },
          create: { eat_out_id: eatOut.id, restaurant_id: restaurant.id },
          update: {},
        })
      }
    } catch (error) {
      this.logger.error(`Failed to save nearby for ${eatOutUuid}:`, error)
    }
  }

  private async downloadMissingPhotos(recommendations: any[]) {
    for (const rec of recommendations) {
      if (!rec.eat_out_uuid) continue
      if (rec.image_url) continue // sudah ada, skip
  
      try {
        const savedPath = await this.googlePlaces.searchAndDownloadPhoto(rec.name)
        if (savedPath) {
          await this.prisma.eatOut.update({
            where: { eat_out_uuid: rec.eat_out_uuid },
            data:  { image_url: savedPath },
          })
          rec.image_url = savedPath // update object langsung
          this.logger.log(`Photo downloaded for ${rec.name}: ${savedPath}`)
        }
      } catch (error) {
        this.logger.error(`Failed to download photo for ${rec.name}:`, error)
      }
    }
  }
}