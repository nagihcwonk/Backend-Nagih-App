import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ArrayMinSize, ArrayMaxSize } from 'class-validator';

export class SubmitOnboardingDto {
  @ApiProperty({
    description: 'Array of 10 answers (index jawaban yang dipilih per pertanyaan)',
    example: [0, 2, 1, 3, 0, 1, 2, 1, 0, 1],
  })
  @IsArray()
  @ArrayMinSize(10)
  @ArrayMaxSize(10)
  answers: number[];
}