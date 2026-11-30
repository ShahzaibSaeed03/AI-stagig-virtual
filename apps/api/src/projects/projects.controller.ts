import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: CreateProjectDto) {
    return this.projects.create(userId, body);
  }

  @Get()
  list(@CurrentUser('id') userId: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.projects.list(userId, Number(page || 1), Number(pageSize || 20));
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.projects.get(userId, id);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: UpdateProjectDto) {
    return this.projects.update(userId, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.projects.remove(userId, id);
  }
}
