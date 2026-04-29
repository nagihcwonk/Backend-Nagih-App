import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsOptional, IsInt, Min, IsBoolean } from 'class-validator'
import { Type } from 'class-transformer'

export class RequestRecipeDto {
  @ApiPropertyOptional({
    example: 'Mau masak tumis kangkung',
    description: 'Request dari user. Kalau kosong, otomatis pakai taste palette user.',
  })
  @IsOptional()
  @IsString()
  message?: string

  @ApiPropertyOptional({
    example: 'user-123-abc',
    description: 'Session ID untuk lanjutkan context. Kalau kosong, buat session baru.',
  })
  @IsOptional()
  @IsString()
  session_id?: string
}

export class QueryCookSelfDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10
}

export class UpdateStepDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  step_number: number

  @ApiProperty({ example: 'done', enum: ['pending', 'done'] })
  @IsString()
  status: 'pending' | 'done'
}

export class UpdateIngredientDto {
  @ApiProperty({ example: 'ing-001' })
  @IsString()
  ingredient_id: string

  @ApiProperty({ example: true })
  @IsBoolean()
  checked: boolean
}