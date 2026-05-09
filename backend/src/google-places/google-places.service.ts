import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../prisma/prisma.service'
import axios from 'axios'
import * as fs   from 'fs'
import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'

export interface NearbyRestaurant {
  place_id:        string
  name:            string
  address:         string
  lat:             number
  long:            number
  rating:          number
  total_ratings:   number
  is_open_now:     boolean | null
  /**
   * ✅ FIX: photo_url sekarang adalah path internal (/uploads/restaurant/xxx.jpg)
   * BUKAN lagi URL Google yang mengandung API key.
   */
  photo_url:       string | null
  google_maps_url: string
  distance_km:     number
  price_level:     number | null
}

@Injectable()
export class GooglePlacesService {
  private readonly logger = new Logger(GooglePlacesService.name)
  private readonly apiKey: string
  private readonly baseUrl = 'https://maps.googleapis.com/maps/api/place'

  /**
   * ✅ FIX: In-memory cache untuk foto makanan (searchPhotoByTitle).
   * Mencegah ribuan hit ke Google Text Search hanya untuk ambil foto.
   * Key = judul makanan (lowercase), Value = path lokal foto.
   */
  private readonly photoCache = new Map<string, string | null>()

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
  ) {
    this.apiKey = this.config.get<string>('GOOGLE_PLACES_API_KEY') ?? ''
  }

  // ==================== NEARBY RESTAURANTS ====================

  async findNearbyRestaurants(
    keyword:  string,
    userLat:  number,
    userLong: number,
    radiusM:  number = 2000,
  ): Promise<NearbyRestaurant[]> {
    /**
     * ✅ FIX: Pembulatan koordinat dari 3 desimal → 2 desimal.
     * 3 desimal = presisi ~111 meter → terlalu sensitif, cache sering miss.
     * 2 desimal = presisi ~1.1 km  → lebih efisien, cocok untuk radius 2km.
     */
    const latRounded   = Math.round(userLat  * 100) / 100
    const longRounded  = Math.round(userLong * 100) / 100
    const keywordLower = keyword.toLowerCase().trim()

    // Cek cache dulu
    const cached = await this.getFromCache(keywordLower, latRounded, longRounded, radiusM)
    if (cached) {
      this.logger.log(`Cache hit: ${keyword} at ${latRounded},${longRounded}`)
      return cached
    }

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

      const rawResults = (response.data.results ?? [])
        .filter((r: any) => r.business_status === 'OPERATIONAL')
        .slice(0, 5)

      /**
       * ✅ FIX: Foto didownload dulu ke server lokal, lalu simpan path-nya.
       * API key TIDAK lagi dikirim ke frontend sama sekali.
       */
      const results: NearbyRestaurant[] = await Promise.all(
        rawResults.map(async (r: any) => {
          let localPhotoPath: string | null = null

          if (r.photos?.[0]?.photo_reference) {
            const googlePhotoUrl = `${this.baseUrl}/photo?maxwidth=400&photo_reference=${r.photos[0].photo_reference}&key=${this.apiKey}`
            localPhotoPath = await this.downloadPhoto(googlePhotoUrl)
          }

          return {
            place_id:        r.place_id,
            name:            r.name,
            address:         r.vicinity ?? '',
            lat:             r.geometry.location.lat,
            long:            r.geometry.location.lng,
            rating:          r.rating ?? 0,
            total_ratings:   r.user_ratings_total ?? 0,
            is_open_now:     r.opening_hours?.open_now ?? null,
            photo_url:       localPhotoPath,  // ✅ path lokal, bukan URL Google
            google_maps_url: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
            distance_km:     this.calculateDistance(userLat, userLong, r.geometry.location.lat, r.geometry.location.lng),
            price_level:     r.price_level ?? null,
          }
        })
      )

      const sorted = results.sort((a, b) => a.distance_km - b.distance_km)

      // Simpan ke cache (6 jam)
      await this.saveToCache(keywordLower, latRounded, longRounded, radiusM, sorted)

      return sorted
    } catch (error) {
      this.logger.error(`Google Places request failed: ${error}`)
      return []
    }
  }

  // ==================== PHOTO SEARCH ====================

  /**
   * ✅ FIX: searchPhotoByTitle sekarang pakai in-memory cache.
   * Sebelumnya: setiap panggilan langsung hit Google API (sangat mahal).
   * Sekarang: hit Google hanya sekali per judul, lalu cache hasilnya.
   *
   * Return value sekarang adalah path lokal (/uploads/eat-out/xxx.jpg),
   * BUKAN URL Google yang mengandung API key.
   */
  async searchPhotoByTitle(title: string): Promise<string | null> {
    const key = title.toLowerCase().trim()

    // Cek in-memory cache dulu
    if (this.photoCache.has(key)) {
      this.logger.log(`Photo cache hit: ${title}`)
      return this.photoCache.get(key) ?? null
    }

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
        this.photoCache.set(key, null) // cache null agar tidak re-hit
        return null
      }

      const result = response.data.results?.[0]
      if (!result?.photos?.[0]?.photo_reference) {
        this.photoCache.set(key, null)
        return null
      }

      // Download dan simpan ke lokal
      const googlePhotoUrl = `${this.baseUrl}/photo?maxwidth=400&photo_reference=${result.photos[0].photo_reference}&key=${this.apiKey}`
      const localPath = await this.searchAndDownloadPhotoFromUrl(googlePhotoUrl)

      // Simpan ke in-memory cache
      this.photoCache.set(key, localPath)

      return localPath
    } catch (error) {
      this.logger.error(`Failed to search photo for ${title}:`, error)
      this.photoCache.set(key, null)
      return null
    }
  }

  /**
   * ✅ FIX: searchAndDownloadPhoto juga pakai in-memory cache.
   * Sama seperti searchPhotoByTitle tapi men-download foto langsung.
   */
  async searchAndDownloadPhoto(title: string): Promise<string | null> {
    // Delegasikan ke searchPhotoByTitle yang sudah ada cache-nya
    return this.searchPhotoByTitle(title)
  }

  /**
   * Private helper: download dari Google Photo URL, simpan ke /uploads/eat-out/
   * Tidak boleh dipanggil langsung dari luar — hanya internal agar API key tidak bocor.
   */
  private async searchAndDownloadPhotoFromUrl(googlePhotoUrl: string): Promise<string | null> {
    try {
      const photoResponse = await axios.get(googlePhotoUrl, {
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
      this.logger.error('searchAndDownloadPhotoFromUrl error:', error)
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

  // ==================== CACHE (DB) ====================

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
    const R    = 6371
    const dLat = this.toRad(lat2 - lat1)
    const dLon = this.toRad(long2 - long1)

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
      Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return Math.round(R * c * 10) / 10
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180)
  }
}