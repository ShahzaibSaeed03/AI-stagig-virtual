import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ImageQuality, RoomType, StagingStyle } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateGenerationDto {
  @ApiProperty()
  @IsString()
  @MinLength(4)
  projectId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(4)
  uploadedImageId!: string;

  @ApiProperty({ enum: RoomType })
  @IsEnum(RoomType)
  roomType!: RoomType;

  @ApiProperty({ enum: StagingStyle })
  @IsEnum(StagingStyle)
  style!: StagingStyle;

  @ApiProperty({ enum: ImageQuality })
  @IsEnum(ImageQuality)
  quality!: ImageQuality;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customInstructions?: string;

  @ApiProperty({ minimum: 1, maximum: 4 })
  @IsInt()
  @Min(1)
  @Max(4)
  variationsCount!: number;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  idempotencyKey!: string;
}
