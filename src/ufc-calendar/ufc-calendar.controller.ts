import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
} from '@nestjs/common';

import { UfcImportService } from './ufc-import/ufc-import.service';
import { AdminGuard } from './admin/admin.guard';

@Controller('ufc-calendar')
@UseGuards(AdminGuard)
export class UfcCalendarController {
  constructor(private readonly ufcImport: UfcImportService) {}

  @Get('events/preview')
  previewUpcomingEvents() {
    return this.ufcImport.previewUpcomingEvents();
  }

  @Get('events/:eventIdOrSlug/card/preview')
  previewEventCard(@Param('eventIdOrSlug') eventIdOrSlug: string) {
    return this.ufcImport.previewEventCard(eventIdOrSlug);
  }

  @Post('events/import')
  importUpcomingEvents() {
    return this.ufcImport.importUpcomingEvents();
  }

  @Post('events/:eventIdOrSlug/card/import')
  importEventCard(@Param('eventIdOrSlug') eventIdOrSlug: string) {
    return this.ufcImport.importEventCard(eventIdOrSlug);
  }

  @Post('events/:eventIdOrSlug/results/import')
  importEventResults(@Param('eventIdOrSlug') eventIdOrSlug: string) {
    return this.ufcImport.importEventResults(eventIdOrSlug);
  }
}