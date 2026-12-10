import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EventService {
  constructor(private prisma: PrismaService) {}

  private getEventStatus(event: any): string {
    const externalStatus = String(event.externalStatus ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (
      ['live', 'in_progress', 'ongoing'].includes(externalStatus)
    ) {
      return 'LIVE';
    }

    if (
      ['completed', 'complete', 'finished', 'final'].includes(
        externalStatus,
      )
    ) {
      return 'COMPLETED';
    }

    if (
      event.fights.length > 0 &&
      event.fights.every(
        (fight: any) =>
          fight.resultData !== null || fight.method !== null,
      )
    ) {
      return 'COMPLETED';
    }

    if (event.startAt && new Date(event.startAt) < new Date()) {
      return 'COMPLETED';
    }

    return 'UPCOMING';
  }

  async findAll() {
    const events = await this.prisma.event.findMany({
      orderBy: {
        startAt: 'asc',
      },
      include: {
        fights: {
          orderBy: {
            cardOrder: 'asc',
          },
        },
      },
    });

    return events.map((event) => ({
      ...event,
      status: this.getEventStatus(event),
    }));
  }

  async findOne(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        fights: {
          orderBy: {
            cardOrder: 'asc',
          },
          include: {
            analyses: {
              orderBy: {
                createdAt: 'desc',
              },
            },
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return {
      ...event,
      status: this.getEventStatus(event),
    };
  }
}