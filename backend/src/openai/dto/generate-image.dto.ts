import { ApiProperty } from "@nestjs/swagger";
import { IsString, MinLength } from "class-validator";

export class GenerateImageDto {
  @ApiProperty({
    example: 'Soto Betawi yang lezat dengan kuah santan gurih',
    description: 'Deskripsi gambar yang ingin dibuat (minimal 10 karakter)',
  })
  @IsString()
  @MinLength(10, { message: 'Prompt minimal 10 karakter' })
  prompt: string
}