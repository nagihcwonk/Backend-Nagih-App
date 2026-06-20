import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreateFeedbackDto {
  @ApiProperty({ example: 'Saran fitur bookmark' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: 'Tolong tambahkan filter bookmark berdasarkan tanggal.' })
  @IsString()
  @IsNotEmpty()
  feedback: string;
}

export class UpdateFeedbackDto extends PartialType(CreateFeedbackDto) {}

export class QueryFeedbackDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 10, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;
}
