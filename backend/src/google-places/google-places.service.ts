import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../prisma/prisma.service'
import axios from 'axios'
import * as fs   from 'fs'
import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'

export interface NearbyRestaurant {
  place_id:      string
  name:          string
  address:       string
  lat:           number
  long:          number
  rating:        number
  total_ratings: number
  is_open_now:   boolean | null
  photo_url:     string | null
  google_maps_url: string
  distance_km:   number
  price_level: number | null
}

@Injectable()
export class GooglePlacesService {
  private readonly logger = new Logger(GooglePlacesService.name)
  private readonly apiKey: string
  private readonly baseUrl = 'https://maps.googleapis.com/maps/api/place'

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
  ) {
    this.apiKey = this.config.get<string>('GOOGLE_PLACES_API_KEY') ?? ''
  }

  async findNearbyRestaurants(
    keyword:  string,
    userLat:  number,
    userLong: number,
    radiusM:  number = 2000,
  ): Promise<NearbyRestaurant[]> {
    // Bulatkan koordinat ke 3 desimal untuk cache yang lebih efisien
    const latRounded  = Math.round(userLat  * 1000) / 1000
    const longRounded = Math.round(userLong * 1000) / 1000
    const keywordLower = keyword.toLowerCase().trim()

    // Cek cache dulu
    const cached = await this.getFromCache(keywordLower, latRounded, longRounded, radiusM)
    if (cached) {
      this.logger.log(`Cache hit: ${keyword} at ${latRounded},${longRounded}`)
      return cached
    }

    // Hit Google Places API
    this.logger.log(`Fetching Google Places: ${keyword} at ${latRounded},${longRounded}`)

    try {
      const response = await axios.get(`${this.baseUrl}/nearbysearch/json`, {
        params: {
          location: `${userLat},${userLong}`,
          radius:   radiusM,
          keyword:  keyword,
          type:     'restaurant',
          key:      this.apiKey,
          language: 'id',
        },
        timeout: 10000,
      })

      if (response.data.status !== 'OK' && response.data.status !== 'ZERO_RESULTS') {
        this.logger.error(`Google Places error: ${response.data.status}`)
        return []
      }

      const results: NearbyRestaurant[] = (response.data.results ?? [])
        .filter((r: any) => r.business_status === 'OPERATIONAL')
        .slice(0, 5) // ambil 5 terdekat saja
        .map((r: any) => ({
          place_id:      r.place_id,
          name:          r.name,
          address:       r.vicinity ?? '',
          lat:           r.geometry.location.lat,
          long:          r.geometry.location.lng,
          rating:        r.rating ?? 0,
          total_ratings: r.user_ratings_total ?? 0,
          is_open_now:   r.opening_hours?.open_now ?? null,
          photo_url:     r.photos?.[0]?.photo_reference
            ? `${this.baseUrl}/photo?maxwidth=400&photo_reference=${r.photos[0].photo_reference}&key=${this.apiKey}`
            : null,
          google_maps_url: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
          distance_km:   this.calculateDistance(userLat, userLong, r.geometry.location.lat, r.geometry.location.lng),
          price_level: r.price_level ?? null,
        }))
        .sort((a: NearbyRestaurant, b: NearbyRestaurant) => a.distance_km - b.distance_km)

      // Simpan ke cache (6 jam)
      await this.saveToCache(keywordLower, latRounded, longRounded, radiusM, results)

      return results
    } catch (error) {
      this.logger.error(`Google Places request failed: ${error}`)
      return []
    }
  }

  async searchPhotoByTitle(title: string): Promise<string | null> {
    try {
      this.logger.log(`Searching photo for: ${title}`)
  
      const response = await axios.get(`${this.baseUrl}/textsearch/json`, {
        params: {
          query:    `${title} makanan Indonesia`,
          type:     'food',
          key:      this.apiKey,
          language: 'id',
        },
        timeout: 10000,
      })
  
      if (response.data.status !== 'OK') return null
  
      const result = response.data.results?.[0]
      if (!result?.photos?.[0]?.photo_reference) return null
  
      // Return URL foto langsung
      return `${this.baseUrl}/photo?maxwidth=400&photo_reference=${result.photos[0].photo_reference}&key=${this.apiKey}`
    } catch (error) {
      this.logger.error(`Failed to search photo for ${title}:`, error)
      return null
    }
  }

  async searchAndDownloadPhoto(title: string): Promise<string | null> {
    try {
      this.logger.log(`Searching photo for: ${title}`)
  
      const response = await axios.get(`${this.baseUrl}/textsearch/json`, {
        params: {
          query:    `${title} makanan Indonesia`,
          type:     'food',
          key:      this.apiKey,
          language: 'id',
        },
        timeout: 10000,
      })

      if (response.data.status !== 'OK') {
        console.log('Text search failed:', response.data.status, response.data.error_message)
        return null
      }

      const result = response.data.results?.[0]

      if (!result?.photos?.[0]?.photo_reference) return null
  
      const photoRef = result.photos[0].photo_reference
      const photoResponse = await axios.get(`${this.baseUrl}/photo`, {
        params: {
          maxwidth:        400,
          photo_reference: photoRef,
          key:             this.apiKey,
        },
        responseType: 'arraybuffer',
        timeout:      15000,
      })
  
      const contentType = photoResponse.headers['content-type'] ?? 'image/jpeg'
      const ext         = contentType.includes('png') ? 'png' : 'jpg'
      const filename    = `${uuidv4()}.${ext}`
  
      const uploadDir = path.join(process.cwd(), 'uploads', 'eat-out')
  
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
      }
  
      const filePath = path.join(uploadDir, filename)
      fs.writeFileSync(filePath, photoResponse.data)

      return `/uploads/eat-out/${filename}`
    } catch (error) {
      console.error('searchAndDownloadPhoto error:', error)
      return null
    }
  }

  async downloadPhoto(photoUrl: string): Promise<string | null> {
    try {
      const response = await axios.get(photoUrl, {
        responseType: 'arraybuffer',
        timeout:      15000,
      })
  
      const contentType = response.headers['content-type'] ?? 'image/jpeg'
      const ext         = contentType.includes('png') ? 'png' : 'jpg'
      const filename    = `${uuidv4()}.${ext}`
  
      const uploadDir = path.join(process.cwd(), 'uploads', 'restaurant')
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
      }
  
      const filePath = path.join(uploadDir, filename)
      fs.writeFileSync(filePath, response.data)
  
      return `/uploads/restaurant/${filename}`
    } catch (error) {
      this.logger.error(`Failed to download restaurant photo:`, error)
      return null
    }
  }

  // ==================== CACHE ====================

  private async getFromCache(
    keyword: string,
    lat:     number,
    long:    number,
    radius:  number,
  ): Promise<NearbyRestaurant[] | null> {
    try {
      const cache = await this.prisma.nearbyRestaurantCache.findUnique({
        where: {
          keyword_lat_long_radius_m: {
            keyword,
            lat,
            long,
            radius_m: radius,
          }
        }
      })

      if (!cache) return null
      if (cache.expires_at < new Date()) {
        // Cache expired → hapus
        await this.prisma.nearbyRestaurantCache.delete({
          where: { id: cache.id }
        })
        return null
      }

      return cache.results as unknown as NearbyRestaurant[]
    } catch {
      return null
    }
  }

  private async saveToCache(
    keyword: string,
    lat:     number,
    long:    number,
    radius:  number,
    results: NearbyRestaurant[],
  ): Promise<void> {
    try {
      await this.prisma.nearbyRestaurantCache.upsert({
        where: {
          keyword_lat_long_radius_m: {
            keyword,
            lat,
            long,
            radius_m: radius,
          }
        },
        create: {
          keyword,
          lat,
          long,
          radius_m:   radius,
          results:    results as any,
          expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000), // 6 jam
        },
        update: {
          results:    results as any,
          expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
        },
      })
    } catch (error) {
      this.logger.error(`Failed to save cache: ${error}`)
    }
  }

  // ==================== HAVERSINE FORMULA ====================

  private calculateDistance(lat1: number, long1: number, lat2: number, long2: number): number {
    const R    = 6371 // radius bumi dalam km
    const dLat = this.toRad(lat2 - lat1)
    const dLon = this.toRad(long2 - long1)

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
      Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return Math.round(R * c * 10) / 10 // bulatkan ke 1 desimal
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180)
  }
}