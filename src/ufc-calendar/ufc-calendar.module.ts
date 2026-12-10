import { Module } from '@nestjs/common';
import { UfcCalendarService } from './ufc-calendar.service';
import { UfcImportService } from './ufc-import/ufc-import.service';
import { UfcCalendarController } from './ufc-calendar.controller';
import { AdminGuard } from './admin/admin.guard';
import { AdminAuthService } from './admin/admin-auth.service';
import { AdminAuthController } from './admin/admin-auth.controller';

@Module({
  providers: [
    UfcCalendarService,
    UfcImportService,
    AdminGuard,
    AdminAuthService,
  ],
  exports: [UfcCalendarService, UfcImportService],
  controllers: [
    UfcCalendarController,
    AdminAuthController,
  ],
})
export class UfcCalendarModule {}