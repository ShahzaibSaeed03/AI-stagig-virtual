import { Body, Controller, Delete, Get, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { JobStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../common/decorators';
import { CreateGenerationDto } from './generations.dto';
import { GenerationsService } from './generations.service';

class RegenerateDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  idempotencyKey!: string;
}

class ListQuery {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  pageSize?: string;

  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;
}

@ApiTags('generations')
@ApiBearerAuth()
@Controller('generations')
export class GenerationsController {
  constructor(private readonly generations: GenerationsService) {}

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: CreateGenerationDto) {
    return this.generations.create(userId, body);
  }

  @Get()
  list(@CurrentUser('id') userId: string, @Query() query: ListQuery) {
    return this.generations.list(userId, Number(query.page || 1), Number(query.pageSize || 20), query.status);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.generations.get(userId, id);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.generations.cancel(userId, id);
  }

  @Post(':id/regenerate')
  regenerate(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: RegenerateDto) {
    return this.generations.regenerate(userId, id, body.idempotencyKey);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.generations.remove(userId, id);
  }

  @Get(':id/images/:imageId/content')
  async content(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @Query('download') download?: string,
  ) {
    const { image, stream } = await this.generations.openGenerated(userId, id, imageId);
    const filename = `staged-${image.variationIndex + 1}.jpg`;
    const disposition = download === '1' ? 'attachment' : 'inline';
    return new StreamableFile(stream, {
      type: image.mimeType,
      disposition: `${disposition}; filename="${filename}"`,
    });
  }
}
