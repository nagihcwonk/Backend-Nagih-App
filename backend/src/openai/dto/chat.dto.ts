import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, ValidateNested, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class MessageDto {
  @ApiProperty({
    enum: ['user', 'assistant', 'system'],
    example: 'user',
  })
  @IsIn(['user', 'assistant', 'system'])
  role: 'user' | 'assistant' | 'system';

  @ApiProperty({ example: 'Halo!' })
  @IsString()
  content: string;
}

export class ChatDto {
  @ApiProperty({ example: 'Jelaskan apa itu NestJS' })
  @IsString()
  prompt: string;
}

export class ChatHistoryDto {
  @ApiProperty({
    type: [MessageDto],
    example: [
      { role: 'system', content: 'Kamu adalah asisten yang helpful' },
      { role: 'user', content: 'Halo!' },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MessageDto)
  messages: MessageDto[];
}