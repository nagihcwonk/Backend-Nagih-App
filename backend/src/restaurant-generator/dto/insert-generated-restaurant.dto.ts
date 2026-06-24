import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMinSize, IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator'

export class GeneratedRestaurantItemDto {
  @ApiProperty({ example: 'ChIJ5W0f...' })
  @IsString()
  google_place_id: string

  @ApiProperty({ example: 'KFC Grand Indonesia' })
  @IsString()
  name: string

  @ApiProperty({ example: 'Grand Indonesia, Jakarta Pusat' })
  @IsString()
  address: string

  @ApiProperty({ example: 'Senin: 10.00-22.00 | Selasa: 10.00-22.00' })
  @IsString()
  open_hours: string

  @ApiProperty({ example: -6.1951 })
  @Type(() => Number)
  @IsNumber()
  lat: number

  @ApiProperty({ example: 106.8203 })
  @Type(() => Number)
  @IsNumber()
  long: number

  @ApiProperty({ example: 'https://maps.google.com/?cid=...' })
  @IsOptional()
  @IsString()
  google_maps_url?: string | null

  @ApiProperty({ example: 4.3 })
  @Type(() => Number)
  @IsNumber()
  rating: number

  @ApiProperty({ example: ['restaurant', 'meal_takeaway'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  types?: string[]

  @ApiProperty({ example: 'places/ChIJ5W0f/photos/AXCi2Q...' })
  @IsOptional()
  @IsString()
  photo_name?: string | null

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/...' })
  @IsOptional()
  @IsString()
  image_url?: string | null
}

export class InsertGeneratedRestaurantDto {
  @ApiProperty({ type: [GeneratedRestaurantItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GeneratedRestaurantItemDto)
  items: GeneratedRestaurantItemDto[]
}
