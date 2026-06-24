import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'

export class GenerateRestaurantFromGooglePlaceDto {
  @ApiProperty({
    example: 'Mall Jatinegara Jakarta',
    description: 'Teks pencarian untuk Google Places Text Search',
  })
  @IsString()
  textQuery: string

  @ApiPropertyOptional({
    example: 'restaurant',
    description: 'Place type yang ingin difilter. Contoh: restaurant, cafe, bakery.',
    default: 'restaurant',
  })
  @IsOptional()
  @IsString()
  includedType?: string

  @ApiPropertyOptional({
    example: 3,
    description: 'Jumlah hasil yang diinginkan. Akan dipetakan ke pageSize karena maxResultCount deprecated di Google Places v1.',
    default: 3,
    minimum: 1,
    maximum: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxResultCount?: number

  @ApiPropertyOptional({
    example: true,
    description: 'Jika true, hasil akan dipaksa sesuai includedType.',
    default: true,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  strictTypeFiltering?: boolean

  @ApiPropertyOptional({
    example: 'id',
    description: 'Kode bahasa untuk hasil Places.',
    default: 'id',
  })
  @IsOptional()
  @IsString()
  languageCode?: string

  @ApiPropertyOptional({
    example: 'ID',
    description: 'Kode region untuk hasil Places.',
    default: 'ID',
  })
  @IsOptional()
  @IsString()
  regionCode?: string

  @ApiPropertyOptional({
    example: false,
    description: 'Jika true, hanya ambil tempat yang sedang buka.',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  openNow?: boolean
}
