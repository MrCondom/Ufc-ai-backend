import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FightService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(eventId?: string) {
    return this.prisma.fight.findMany({
      where: eventId ? { eventId } : undefined,
      orderBy: [
        { event: { startAt: 'asc' } },
        { cardOrder: 'asc' },
      ],
      include: {
        event: true,
        analyses: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
  }

  async findOne(id: string) {
    const fight = await this.prisma.fight.findUnique({
      where: { id },
      include: {
        event: true,
        analyses: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!fight) {
      throw new NotFoundException('Fight not found');
    }

    return fight;
  }
}