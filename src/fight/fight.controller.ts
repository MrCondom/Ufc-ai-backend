import { Controller, Get, Param, Query } from '@nestjs/common';
import { FightService } from './fight.service';

@Controller('fights')
export class FightController {
  constructor(private readonly fightService: FightService) {}

  @Get()
  findAll(@Query('eventId') eventId?: string) {
    return this.fightService.findAll(eventId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.fightService.findOne(id);
  }
}