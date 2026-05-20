import { ApiProperty, PartialType } from '@nestjs/swagger'
import { IsString } from 'class-validator'

export class CreateFoodDrinkDto {
  @ApiProperty({ example: 'Nasi Goreng Spesial' })
  @IsString()
  title: string
}

export class UpdateFoodDrinkDto extends PartialType(CreateFoodDrinkDto) {}