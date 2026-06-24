import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import axios from 'axios'
import { PrismaService } from '../../prisma/prisma.service'
import { GooglePlacesService } from '@/google-places/google-places.service'
import { GenerateRestaurantFromGooglePlaceDto } from './dto/generate-restaurant.dto'
import { GeneratedRestaurantItemDto, InsertGeneratedRestaurantDto } from './dto/insert-generated-restaurant.dto'

type GooglePlaceTextSearchResult = {
  id?: string
  displayName?: { text?: string }
  formattedAddress?: string
  location?: { latitude?: number, longitude?: number }
  types?: string[]
  rating?: number
  googleMapsUri?: string
  currentOpeningHours?: {
    weekdayDescriptions?: string[]
    openNow?: boolean
  }
  photos?: Array<{ name?: string }>
  businessStatus?: string
}

@Injectable()
export class RestaurantGeneratorService {
  private readonly logger = new Logger(RestaurantGeneratorService.name)
  private readonly apiKey: string
  private readonly textSearchUrl = 'https://places.googleapis.com/v1/places:searchText'

  private readonly previewLimitSettingKey = 'restaurant_generator_preview_daily_limit'
  private readonly previewFeatureKey = 'restaurant_generator_google_place_preview'

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly googlePlacesService: GooglePlacesService,
  ) {
    this.apiKey = this.config.get<string>('GOOGLE_PLACES_API_KEY') ?? ''
  }

  async getGooglePlacePreviewQuota(userId: bigint) {
    const quota = await this.getPreviewQuotaStatus(userId)
  
    return {
      message: 'Quota generate preview restaurant berhasil diambil',
      data: quota,
    }
  }
  
  private async getPreviewQuotaStatus(userId: bigint) {
    const today = this.getJakartaDateOnly()
    const limit = await this.getPreviewDailyLimit()
  
    const usage = await this.prisma.userFeatureUsage.findUnique({
      where: {
        user_id_feature_key: {
          user_id: userId,
          feature_key: this.previewFeatureKey,
        },
      },
    })
  
    const used = usage && this.isSameDateOnly(usage.usage_date, today)
      ? usage.usage_count
      : 0
  
    return this.buildQuotaMeta(limit, used)
  }
  

  async previewFromGooglePlace(dto: GenerateRestaurantFromGooglePlaceDto, userId: bigint) {
    if (!this.apiKey) {
      throw new InternalServerErrorException('GOOGLE_PLACES_API_KEY belum dikonfigurasi')
    }

    const textQuery = dto.textQuery?.trim()
    if (!textQuery) {
      throw new BadRequestException('textQuery wajib diisi')
    }

    const quota = await this.consumePreviewQuota(userId)

    const includedType = dto.includedType?.trim() || 'restaurant'
    const pageSize = Math.min(Math.max(dto.maxResultCount ?? 3, 1), 3)

    const requestBody = {
      textQuery,
      includedType,
      strictTypeFiltering: dto.strictTypeFiltering ?? true,
      languageCode: dto.languageCode?.trim() || 'id',
      regionCode: dto.regionCode?.trim() || 'ID',
      pageSize,
      ...(dto.openNow !== undefined ? { openNow: dto.openNow } : {}),
    }

    try {
      const response = await axios.post(
        this.textSearchUrl,
        requestBody,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': this.apiKey,
            'X-Goog-FieldMask': [
              'places.id',
              'places.displayName',
              'places.location',
              'places.formattedAddress',
              'places.types',
              'places.rating',
              'places.googleMapsUri',
              'places.currentOpeningHours',
              'places.photos',
              'places.businessStatus',
            ].join(','),
          },
          timeout: 20000,
        },
      )

      const places = Array.isArray(response.data?.places)
        ? response.data.places as GooglePlaceTextSearchResult[]
        : []

      const validPlaces = places.filter((place) => this.isValidPlace(place))
      const previewItems = (
        await Promise.all(validPlaces.map((place) => this.mapPlaceToPreview(place)))
      ).filter(Boolean)

      return {
        message: 'Preview restaurant dari Google Places berhasil',
        data: previewItems,
        meta: {
          text_query: textQuery,
          included_type: includedType,
          max_result_count: pageSize,
          requested_with_page_size: pageSize,
          total_places: places.length,
          total_preview: previewItems.length,
          quota,
        },
      }
    } catch (error: any) {
      const errorMessage = error?.response?.data?.error?.message ?? error?.message ?? 'Unknown error'
      this.logger.error(`Google Places searchText failed: ${errorMessage}`)
      throw new InternalServerErrorException(`Gagal generate restaurant dari Google Places: ${errorMessage}`)
    }
  }

  async insertGeneratedRestaurants(dto: InsertGeneratedRestaurantDto) {
    const savedRestaurants = (
      await Promise.all(dto.items.map((item) => this.upsertRestaurantFromPreview(item)))
    ).filter(Boolean)

    return {
      message: 'Restaurant berhasil disimpan ke database',
      data: savedRestaurants,
      meta: {
        total_requested: dto.items.length,
        total_saved: savedRestaurants.length,
      },
    }
  }

  private isValidPlace(place: GooglePlaceTextSearchResult): boolean {
    return !!(
      place?.id &&
      place?.displayName?.text &&
      place?.formattedAddress &&
      typeof place?.location?.latitude === 'number' &&
      typeof place?.location?.longitude === 'number' &&
      place?.businessStatus !== 'CLOSED_PERMANENTLY'
    )
  }

  private async mapPlaceToPreview(place: GooglePlaceTextSearchResult): Promise<GeneratedRestaurantItemDto | null> {
    if (!this.isValidPlace(place)) return null

    const photoName = place.photos?.[0]?.name
    const previewImageUrl = photoName ? await this.getPhotoMediaUrl(photoName) : null

    return {
      google_place_id: place.id!,
      name:            place.displayName!.text!,
      address:         place.formattedAddress!,
      open_hours:      this.formatOpenHours(place.currentOpeningHours),
      lat:             place.location!.latitude!,
      long:            place.location!.longitude!,
      google_maps_url: place.googleMapsUri ?? null,
      rating:          place.rating ?? 0,
      types:           place.types ?? [],
      photo_name:      photoName ?? null,
      image_url:       previewImageUrl,
    }
  }

  private async upsertRestaurantFromPreview(item: GeneratedRestaurantItemDto) {
    const imageUrl = item.photo_name
      ? await this.resolvePhotoUrlFromName(item.photo_name, item.google_place_id)
      : null

    return this.prisma.restaurant.upsert({
      where: { google_place_id: item.google_place_id },
      create: {
        name:            item.name,
        address:         item.address,
        open_hours:      item.open_hours,
        lat:             item.lat,
        long:            item.long,
        google_maps_url: item.google_maps_url ?? null,
        google_place_id: item.google_place_id,
        rating:          item.rating ?? 0,
        ...(imageUrl ? { image_url: imageUrl } : {}),
      },
      update: {
        name:            item.name,
        address:         item.address,
        open_hours:      item.open_hours,
        lat:             item.lat,
        long:            item.long,
        google_maps_url: item.google_maps_url ?? null,
        google_place_id: item.google_place_id,
        rating:          item.rating ?? 0,
        deleted_at:      null,
        ...(imageUrl ? { image_url: imageUrl } : {}),
      },
    })
  }

  private formatOpenHours(openingHours?: GooglePlaceTextSearchResult['currentOpeningHours']): string {
    const weekdayDescriptions = openingHours?.weekdayDescriptions?.filter(Boolean) ?? []
    if (weekdayDescriptions.length > 0) {
      const firstDay = weekdayDescriptions[0] ?? ''
      const timePart = firstDay.split(': ').slice(1).join(': ').trim()

      if (timePart) {
        return timePart
          .replace(/–/g, '-')
          .replace(/\./g, ':')
          .replace(/\s*-\s*/g, '-')
      }
    }

    if (openingHours?.openNow === true) return 'Buka'
    if (openingHours?.openNow === false) return 'Tutup'

    return 'Tidak diketahui'
  }

  private async getPhotoMediaUrl(photoName: string): Promise<string | null> {
    try {
      const response = await axios.get(
        `https://places.googleapis.com/v1/${photoName}/media`,
        {
          headers: {
            'X-Goog-Api-Key': this.apiKey,
          },
          params: {
            maxWidthPx: 400,
            skipHttpRedirect: true,
          },
          timeout: 15000,
        },
      )

      return response.data?.photoUri ?? null
    } catch (error: any) {
      this.logger.warn(`Failed to get photo media url for ${photoName}: ${error?.message ?? error}`)
      return null
    }
  }

  private async resolvePhotoUrlFromName(photoName: string, googlePlaceId: string): Promise<string | null> {
    const photoUri = await this.getPhotoMediaUrl(photoName)
    if (!photoUri) return null

    try {
      return await this.googlePlacesService.downloadPhoto(photoUri)
    } catch (error: any) {
      this.logger.warn(`Failed to download photo for place ${googlePlaceId}: ${error?.message ?? error}`)
      return null
    }
  }

  private async consumePreviewQuota(userId: bigint) {
    return this.prisma.$transaction(async (tx) => {
      const today = this.getJakartaDateOnly()
      const limit = await this.getPreviewDailyLimit(tx)
  
      await tx.userFeatureUsage.upsert({
        where: {
          user_id_feature_key: {
            user_id: userId,
            feature_key: this.previewFeatureKey,
          },
        },
        create: {
          user_id: userId,
          feature_key: this.previewFeatureKey,
          usage_count: 0,
          limit_count: limit,
          usage_date: today,
        },
        update: {
          limit_count: limit,
        },
      })
  
      const usage = await tx.userFeatureUsage.findUnique({
        where: {
          user_id_feature_key: {
            user_id: userId,
            feature_key: this.previewFeatureKey,
          },
        },
      })
  
      if (!usage) {
        throw new InternalServerErrorException('Data quota generate tidak ditemukan')
      }
  
      if (!this.isSameDateOnly(usage.usage_date, today)) {
        await tx.userFeatureUsage.update({
          where: {
            id: usage.id,
          },
          data: {
            usage_count: 0,
            usage_date: today,
            limit_count: limit,
            last_used_at: null,
          },
        })
      }
  
      const incrementResult = await tx.userFeatureUsage.updateMany({
        where: {
          user_id: userId,
          feature_key: this.previewFeatureKey,
          usage_date: today,
          usage_count: {
            lt: limit,
          },
        },
        data: {
          usage_count: {
            increment: 1,
          },
          limit_count: limit,
          last_used_at: new Date(),
        },
      })
  
      if (incrementResult.count === 0) {
        const latestUsage = await tx.userFeatureUsage.findUnique({
          where: {
            user_id_feature_key: {
              user_id: userId,
              feature_key: this.previewFeatureKey,
            },
          },
        })
  
        const used = latestUsage?.usage_count ?? limit
        const quota = this.buildQuotaMeta(limit, used)
  
        throw new ForbiddenException({
          message: `Limit generate preview hari ini sudah habis (${quota.used}/${quota.limit}). Coba lagi besok.`,
          quota,
        })
      }
  
      const latestUsage = await tx.userFeatureUsage.findUnique({
        where: {
          user_id_feature_key: {
            user_id: userId,
            feature_key: this.previewFeatureKey,
          },
        },
      })
  
      const used = latestUsage?.usage_count ?? 0
  
      return this.buildQuotaMeta(limit, used)
    })
  }
  
  private async getPreviewDailyLimit(tx: any = this.prisma): Promise<number> {
    const setting = await tx.systemSetting.findUnique({
      where: {
        key: this.previewLimitSettingKey,
      },
    })
  
    const parsedLimit = Number(setting?.value ?? 3)
  
    if (!Number.isFinite(parsedLimit) || parsedLimit < 1) {
      return 3
    }
  
    return Math.floor(parsedLimit)
  }
  
  private buildQuotaMeta(limit: number, used: number) {
    return {
      limit,
      used,
      remaining: Math.max(limit - used, 0),
      reset_at: '00:00 WIB',
      timezone: 'Asia/Jakarta',
    }
  }
  
  private getJakartaDateOnly(): Date {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
  
    const dateString = formatter.format(new Date())
  
    return new Date(`${dateString}T00:00:00.000Z`)
  }
  
  private isSameDateOnly(dateA: Date, dateB: Date): boolean {
    return dateA.toISOString().slice(0, 10) === dateB.toISOString().slice(0, 10)
  }
}
