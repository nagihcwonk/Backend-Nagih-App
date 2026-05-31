import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator'

export class QueryExploreDto {
  @ApiPropertyOptional({ description: 'Latitude user (wajib)', example: -6.2088 })
  @Type(() => Number)
  @IsNumber()
  lat: number

  @ApiPropertyOptional({ description: 'Longitude user (wajib)', example: 106.8456 })
  @Type(() => Number)
  @IsNumber()
  long: number

  @ApiPropertyOptional({ description: 'Cari hidangan, restoran, area', example: 'soto' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ description: 'Filter mood', example: 'lapar_banget', enum: ['lelah', 'santai', 'semangat', 'stress', 'lapar_banget', 'senang'] })
  @IsOptional()
  @IsString()
  mood?: string

  @ApiPropertyOptional({ description: 'Harga minimum', example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price_min?: number

  @ApiPropertyOptional({ description: 'Harga maximum', example: 50000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price_max?: number

  @ApiPropertyOptional({ description: 'Filter restoran terdekat', example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  nearest?: boolean

  @ApiPropertyOptional({ description: 'Filter halal', example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  halal?: boolean

  @ApiPropertyOptional({ description: 'Filter rating tertinggi', example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  top_rating?: boolean

  @ApiPropertyOptional({ description: 'Limit rekomendasi masakan', example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  recipe_limit?: number

  @ApiPropertyOptional({ description: 'Limit rekomendasi restoran', example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  eat_out_limit?: number
}

// DTO untuk getAllRecipes — hanya search + pagination
export class QueryExploreRecipesDto {
  @ApiPropertyOptional({ description: 'Cari masakan', example: 'ayam' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number
}

// DTO untuk getAllRestaurants — semua filter kecuali limit recipe
export class QueryExploreRestaurantsDto {
  @ApiPropertyOptional({ description: 'Latitude user', example: -6.2088 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number

  @ApiPropertyOptional({ description: 'Longitude user', example: 106.8456 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  long?: number

  @ApiPropertyOptional({ description: 'Cari hidangan atau restoran', example: 'soto' })
  @IsOptional()
  @IsString()
  search?: string

  @ApiPropertyOptional({ description: 'Filter mood', example: 'lapar_banget', enum: ['lelah', 'santai', 'semangat', 'stress', 'lapar_banget', 'senang'] })
  @IsOptional()
  @IsString()
  mood?: string

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price_min?: number

  @ApiPropertyOptional({ example: 50000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price_max?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  nearest?: boolean

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  halal?: boolean

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  top_rating?: boolean

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number
}