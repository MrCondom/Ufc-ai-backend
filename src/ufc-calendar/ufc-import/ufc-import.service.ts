import {
  Injectable,
  Logger,
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
  BadGatewayException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { UfcCalendarService } from '../ufc-calendar.service';

interface UfcFighter {
  id: string | number;
  slug?: string;
  name: string;
  [key: string]: any;
}

export interface UfcCardFight {
  id: string | number;
  ordering?: number;
  card_section?: string | null;
  weight_class?: string | null;
  division_slug?: string | null;
  is_title?: boolean;
  is_main?: boolean;
  scheduled_rounds?: number | null;
  status?: string | null;
  fighter_a: UfcFighter;
  fighter_b: UfcFighter;
  result?: any;
  [key: string]: any;
}

export interface UfcEvent {
  id: string | number;
  slug: string;
  title: string;
  short_title?: string | null;
  org?: string | null;
  sport?: string | null;
  starts_at?: string;
  main_card_at?: string | null;
  prelims_at?: string | null;
  early_prelims_at?: string | null;
  tz?: string | null;
  status?: string | null;
  is_ppv?: boolean;
  is_title_card?: boolean;
  venue?: any;
  card?: UfcCardFight[];
  [key: string]: any;
}

@Injectable()
export class UfcImportService {
  private readonly logger = new Logger(UfcImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ufcCalendar: UfcCalendarService,
  ) {}

  private parseDate(value?: string | null): Date | null {
    if (!value) return null;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private parseNumber(value: any): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private mapEventStatus(status?: string | null): string {
    const normalized = String(status ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (['live', 'in_progress', 'ongoing'].includes(normalized)) {
      return 'LIVE';
    }

    if (
      ['completed', 'complete', 'finished', 'final'].includes(normalized)
    ) {
      return 'COMPLETED';
    }

    return 'UPCOMING';
  }

  private mapFightStatus(status?: string | null): string {
    const normalized = String(status ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (
      ['cancelled', 'canceled', 'withdrawn', 'removed'].includes(normalized)
    ) {
      return 'CANCELLED';
    }

    if (['live', 'in_progress', 'ongoing'].includes(normalized)) {
      return 'LIVE';
    }

    if (
      ['completed', 'complete', 'finished', 'final'].includes(normalized)
    ) {
      return 'COMPLETED';
    }

    return 'UPCOMING';
  }

  private mapCardSection(section?: string | null): string | null {
    const normalized = String(section ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (['main', 'main_card'].includes(normalized)) {
      return 'MAIN_CARD';
    }

    if (['prelim', 'prelims', 'preliminary'].includes(normalized)) {
      return 'PRELIMS';
    }

    if (
      ['early_prelim', 'early_prelims', 'early_preliminary'].includes(
        normalized,
      )
    ) {
      return 'EARLY_PRELIMS';
    }

    return section ?? null;
  }

  private getVenueData(venue: any) {
    if (!venue || typeof venue !== 'object') {
      return {
        venue: null,
        city: null,
        region: null,
        country: null,
      };
    }

    return {
      venue: venue.name ?? venue.venue ?? null,
      city: venue.city ?? null,
      region: venue.region ?? venue.state ?? null,
      country: venue.country ?? null,
    };
  }

  private async getEventDetails(
    eventIdOrSlug: string,
  ): Promise<UfcEvent> {
    const response: any = await this.ufcCalendar.get(
      `/events/${encodeURIComponent(eventIdOrSlug)}`,
    );

    const event = response?.data ?? response;

    if (!event || !event.id || !event.slug || !Array.isArray(event.card)) {
      throw new BadRequestException(
        'UFCalendar returned invalid event details or an invalid fight card.',
      );
    }

    return event as UfcEvent;
  }

  private async saveEvent(eventData: UfcEvent) {
    const venue = this.getVenueData(eventData.venue);

    const data = {
      externalId: String(eventData.id),
      slug: eventData.slug,
      name: eventData.title,
      shortTitle: eventData.short_title ?? null,
      organization: eventData.org ?? 'UFC',
      sport: eventData.sport ?? 'mma',
      startAt: this.parseDate(eventData.starts_at),
      mainCardAt: this.parseDate(eventData.main_card_at),
      prelimsAt: this.parseDate(eventData.prelims_at),
      earlyPrelimsAt: this.parseDate(eventData.early_prelims_at),
      timezone: eventData.tz ?? null,
      status: this.mapEventStatus(eventData.status),
      externalStatus: eventData.status ?? null,
      venue: venue.venue,
      city: venue.city,
      region: venue.region,
      country: venue.country,
      isPpv: eventData.is_ppv ?? false,
      isTitleCard: eventData.is_title_card ?? false,
      externalData: eventData,
    };

    return this.prisma.event.upsert({
      where: {
        externalId: String(eventData.id),
      },
      create: data as any,
      update: data as any,
    });
  }

  private async getFighterSnapshot(
    fighter: UfcFighter,
    cache: Map<string, any>,
  ): Promise<any> {
    if (!fighter || fighter.id === undefined || !fighter.name) {
      throw new BadRequestException(
        'UFCalendar returned a fight with incomplete fighter information.',
      );
    }

    const externalId = String(fighter.id);

    const cached = cache.get(externalId);
    if (cached) {
      return cached;
    }

    const identifier = fighter.slug || externalId;

    const response: any = await this.ufcCalendar.getFighter(identifier);
    const profile = response?.data ?? response;

    if (!profile || profile.id === undefined) {
      throw new BadGatewayException(
        `UFCalendar returned an invalid profile for ${fighter.name}.`,
      );
    }

    const snapshot = {
      ...profile,
      id: String(profile.id),
    };

    cache.set(externalId, snapshot);

    return snapshot;
  }

  async previewUpcomingEvents() {
    const response: any = await this.ufcCalendar.getEvents({
      org: 'ufc',
      status: 'upcoming',
      limit: 20,
    });

    return response?.data ?? response;
  }

  async previewEventCard(eventIdOrSlug: string) {
    const event = await this.getEventDetails(eventIdOrSlug);

    return {
      event: {
        id: event.id,
        slug: event.slug,
        title: event.title,
        status: event.status,
        starts_at: event.starts_at,
      },
      fights: event.card,
    };
  }

  async importUpcomingEvents() {
    const events: any = await this.previewUpcomingEvents();

    if (!Array.isArray(events)) {
      throw new BadGatewayException(
        'UFCalendar returned an invalid events list.',
      );
    }

    let imported = 0;
    let failed = 0;

    for (const event of events) {
      try {
        await this.saveEvent(event as UfcEvent);
        imported++;
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to import event ${event?.slug ?? event?.id ?? 'unknown'}: ${
            error instanceof Error ? error.message : 'Unknown error'
          }`,
        );
      }
    }

    return {
      total: events.length,
      imported,
      failed,
    };
  }

  async importEventCard(eventIdOrSlug: string) {
    const eventData = await this.getEventDetails(eventIdOrSlug);
    const event = await this.saveEvent(eventData);

    const fighterCache = new Map<string, any>();

    let imported = 0;
    let failed = 0;
    let unchanged = 0;

    for (const cardFight of eventData.card ?? []) {
      try {
        if (!cardFight.id) {
          throw new BadRequestException(
            'UFCalendar returned a fight without an ID.',
          );
        }

        // Fetch sequentially. The shared UFCalendar service controls
        // request spacing and prevents unnecessary concurrent requests.
        const fighterAData = await this.getFighterSnapshot(
          cardFight.fighter_a,
          fighterCache,
        );

        const fighterBData = await this.getFighterSnapshot(
          cardFight.fighter_b,
          fighterCache,
        );

        const externalId = String(cardFight.id);
        const existing = await this.prisma.fight.findUnique({
          where: { externalId },
        });

        const fighterAExternalId = String(cardFight.fighter_a.id);
        const fighterBExternalId = String(cardFight.fighter_b.id);

        const matchupChanged =
          !!existing &&
          (existing.fighterAExternalId !== fighterAExternalId ||
            existing.fighterBExternalId !== fighterBExternalId);

        const previousMatchups: any[] = Array.isArray(
          existing?.previousMatchups,
        )
          ? [...(existing.previousMatchups as any[])]
          : [];

        if (matchupChanged && existing) {
          previousMatchups.push({
            fighterAExternalId: existing.fighterAExternalId,
            fighterAName: existing.fighterAName,
            fighterAData: existing.fighterAData,
            fighterBExternalId: existing.fighterBExternalId,
            fighterBName: existing.fighterBName,
            fighterBData: existing.fighterBData,
            replacedAt: new Date().toISOString(),
          });
        }

        const hasExistingResult =
          existing?.resultData != null || existing?.method != null;

        const mappedStatus = this.mapFightStatus(cardFight.status);

        const fightData = {
          eventId: event.id,
          cardOrder: this.parseNumber(cardFight.ordering),
          cardSection: this.mapCardSection(cardFight.card_section),
          weightClass: cardFight.weight_class ?? null,
          divisionSlug: cardFight.division_slug ?? null,
          scheduledRounds: this.parseNumber(cardFight.scheduled_rounds),
          isTitleFight: cardFight.is_title ?? false,
          isMainEvent: cardFight.is_main ?? false,
          status: hasExistingResult ? 'COMPLETED' : mappedStatus,
          externalStatus: cardFight.status ?? null,
          fighterAExternalId,
          fighterAName: cardFight.fighter_a.name,
          fighterAData,
          fighterBExternalId,
          fighterBName: cardFight.fighter_b.name,
          fighterBData,
          previousMatchups,
          externalData: cardFight,
        };

        await this.prisma.fight.upsert({
          where: { externalId },
          create: {
            externalId,
            ...fightData,
          } as any,
          update: fightData as any,
        });

        if (matchupChanged) {
          imported++;
        } else if (existing) {
          unchanged++;
        } else {
          imported++;
        }
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to import fight ${cardFight?.id ?? 'unknown'}: ${
            error instanceof Error ? error.message : 'Unknown error'
          }`,
        );
      }
    }

    return {
      event: {
        id: event.id,
        externalId: event.externalId,
        name: event.name,
      },
      totalFights: (eventData.card ?? []).length,
      imported,
      unchanged,
      failed,
    };
  }

  async importEventResults(eventIdOrSlug: string) {
    const eventData = await this.getEventDetails(eventIdOrSlug);

    const event = await this.prisma.event.findUnique({
      where: {
        externalId: String(eventData.id),
      },
      include: {
        fights: true,
      },
    });

    if (!event) {
      throw new NotFoundException(
        'Event has not been imported. Import its event card first.',
      );
    }

    let updated = 0;
    let skipped = 0;
    let failed = 0;

    for (const cardFight of eventData.card ?? []) {
      try {
        const externalId = String(cardFight.id);

        const localFight = await this.prisma.fight.findUnique({
          where: { externalId },
        });

        if (!localFight) {
          skipped++;
          continue;
        }

        const cardStatus = this.mapFightStatus(cardFight.status);
        const hasCardResult = cardFight.result != null;

        if (cardStatus !== 'COMPLETED' && !hasCardResult) {
          skipped++;
          continue;
        }

        const response: any = await this.ufcCalendar.getFight(
          cardFight.id,
        );

        const fightDetails = response?.data ?? response;
        const result =
          fightDetails?.result ??
          response?.result ??
          cardFight.result;

        if (!result || typeof result !== 'object') {
          skipped++;
          continue;
        }

        const winnerId =
          result.winner_fighter_id ??
          result.winner_id ??
          result.winner?.id ??
          null;

        const winnerExternalId =
          winnerId === null || winnerId === undefined
            ? null
            : String(winnerId);

        if (
          winnerExternalId !== null &&
          winnerExternalId !== localFight.fighterAExternalId &&
          winnerExternalId !== localFight.fighterBExternalId
        ) {
          throw new BadRequestException(
            `UFCalendar returned an unknown winner for fight ${externalId}.`,
          );
        }

        const resultRound = this.parseNumber(
          result.round ?? result.result_round,
        );

        const resultTimeSeconds = this.parseNumber(
          result.time_seconds ?? result.result_time_seconds,
        );

        await this.prisma.fight.update({
          where: { id: localFight.id },
          data: {
            status: 'COMPLETED',
            externalStatus: cardFight.status ?? 'completed',
            winnerExternalId,
            method: result.method ?? null,
            methodNormalized: result.method_normalized ?? null,
            finishDetail: result.finish_detail ?? null,
            finishPosition: result.finish_position ?? null,
            finishTarget: result.finish_target ?? null,
            resultRound,
            resultTime: result.time ?? result.result_time ?? null,
            resultTimeSeconds,
            resultDetails: result.details ?? result.judges ?? null,
            referee:
              result.referee ??
              fightDetails?.referee ??
              cardFight.referee ??
              null,
            bonus:
              result.bonus ??
              fightDetails?.bonus ??
              cardFight.bonus ??
              null,
            resultData: result,
            resultSyncedAt: new Date(),
          } as any,
        });

        updated++;
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to import result for fight ${cardFight?.id ?? 'unknown'}: ${
            error instanceof Error ? error.message : 'Unknown error'
          }`,
        );
      }
    }

    const refreshedEvent = await this.prisma.event.findUnique({
      where: { id: event.id },
      include: { fights: true },
    });

    const externalStatus = this.mapEventStatus(eventData.status);

    const allFightsCompleted =
      refreshedEvent!.fights.length > 0 &&
      refreshedEvent!.fights.every(
        (fight) => fight.resultData != null || fight.method != null,
      );

    let eventStatus = 'UPCOMING';

    if (externalStatus === 'LIVE') {
      eventStatus = 'LIVE';
    } else if (
      externalStatus === 'COMPLETED' ||
      allFightsCompleted ||
      (refreshedEvent!.startAt &&
        refreshedEvent!.startAt.getTime() < Date.now())
    ) {
      eventStatus = 'COMPLETED';
    }

    await this.prisma.event.update({
      where: { id: event.id },
      data: {
        status: eventStatus,
        externalStatus: eventData.status ?? null,
        externalData: eventData,
      } as any,
    });

    return {
      event: {
        id: event.id,
        externalId: event.externalId,
        name: event.name,
        status: eventStatus,
      },
      totalFights: (eventData.card ?? []).length,
      updated,
      skipped,
      failed,
    };
  }
}