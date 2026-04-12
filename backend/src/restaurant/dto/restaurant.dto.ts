import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import { IsString, IsNumber, IsOptional } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateRestaurantDto {
  @ApiProperty({ example: 'Soto Betawi Kenangan' })
  @IsString()
  name: string

  @ApiProperty({ example: 'Gg. Serpong, Tangerang Selatan' })
  @IsString()
  address: string

  @ApiProperty({ example: '07:00-21:00' })
  @IsString()
  open_hours: string

  @ApiProperty({ example: -6.2146 })
  @Type(() => Number)
  @IsNumber()
  lat: number

  @ApiProperty({ example: 106.8451 })
  @Type(() => Number)
  @IsNumber()
  long: number

  @ApiPropertyOptional({ example: 'https://maps.app.goo.gl/xxx' })
  @IsOptional()
  @IsString()
  google_maps_url?: string
}

export class UpdateRestaurantDto extends PartialType(CreateRestaurantDto) {}