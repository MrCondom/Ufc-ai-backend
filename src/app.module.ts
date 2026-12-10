import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { EventModule } from './event/event.module';
import { FightModule } from './fight/fight.module';
import { AnalysisModule } from './analysis/analysis.module';
import { UfcCalendarModule } from './ufc-calendar/ufc-calendar.module';

@Module({
  imports: [
    PrismaModule,
    EventModule,
    FightModule,
    AnalysisModule,
    UfcCalendarModule,
  ],
})
export class AppModule {}