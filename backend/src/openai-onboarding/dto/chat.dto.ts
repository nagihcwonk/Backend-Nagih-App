import { ApiProperty } from "@nestjs/swagger";
import { IsString } from "class-validator";

export class ChatDto {
  @ApiProperty({ example: 'Jelaskan apa itu NestJS' })
  @IsString()
  prompt: string;
}