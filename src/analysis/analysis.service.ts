import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAIService } from '../ai/openai.service';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openAIService: OpenAIService,
  ) {}

  private getEffectiveEventStatus(event: any, fights: any[]): string {
    const externalStatus = String(event.externalStatus ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (['live', 'in_progress', 'ongoing'].includes(externalStatus)) {
      return 'LIVE';
    }

    if (['completed', 'complete', 'finished', 'final'].includes(externalStatus)) {
      return 'COMPLETED';
    }

    if (
      fights.length > 0 &&
      fights.every(
        (fight) => fight.resultData != null || fight.method != null,
      )
    ) {
      return 'COMPLETED';
    }

    if (event.startAt && new Date(event.startAt) < new Date()) {
      return 'COMPLETED';
    }

    return 'UPCOMING';
  }

  private buildAnalysisInput(fight: any) {
    return {
      event: {
        externalId: fight.event.externalId,
        name: fight.event.name,
        shortTitle: fight.event.shortTitle,
        startAt: fight.event.startAt,
        timezone: fight.event.timezone,
        venue: fight.event.venue,
        city: fight.event.city,
        region: fight.event.region,
        country: fight.event.country,
        externalData: fight.event.externalData,
      },
      fight: {
        externalId: fight.externalId,
        cardOrder: fight.cardOrder,
        cardSection: fight.cardSection,
        weightClass: fight.weightClass,
        divisionSlug: fight.divisionSlug,
        scheduledRounds: fight.scheduledRounds,
        isTitleFight: fight.isTitleFight,
        isMainEvent: fight.isMainEvent,
        externalData: fight.externalData,
        previousMatchups: fight.previousMatchups,
      },
      fighterA: {
        id: fight.fighterAExternalId,
        name: fight.fighterAName,
        ...fight.fighterAData,
      },
      fighterB: {
        id: fight.fighterBExternalId,
        name: fight.fighterBName,
        ...fight.fighterBData,
      },
    };
  }

  async generate(fightId: string) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: fightId },
      include: {
        event: {
          include: {
            fights: true,
          },
        },
      },
    });

    if (!fight) {
      throw new NotFoundException('Fight not found');
    }

    const eventStatus = this.getEffectiveEventStatus(
      fight.event,
      fight.event.fights,
    );

    if (fight.status !== 'UPCOMING' || eventStatus !== 'UPCOMING') {
      throw new BadRequestException(
        'Analysis can only be generated for an upcoming fight',
      );
    }

    const existingAnalysis = await this.prisma.aIAnalysis.findFirst({
      where: {
        fightId: fight.id,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existingAnalysis) {
      return existingAnalysis;
    }

    const analysisInput = this.buildAnalysisInput(fight);
    const aiResult = await this.openAIService.analyze(analysisInput);

    const probabilityTotal =
      aiResult.fighterAProbability + aiResult.fighterBProbability;

    if (Math.abs(probabilityTotal - 100) > 0.01) {
      throw new BadRequestException(
        'AI returned probabilities that do not add up to 100',
      );
    }

    if (
      aiResult.predictedMethod !== 'DRAW' &&
      aiResult.predictedWinnerId !== fight.fighterAExternalId &&
      aiResult.predictedWinnerId !== fight.fighterBExternalId
    ) {
      throw new BadRequestException('AI returned an invalid predicted winner');
    }

    if (
      aiResult.predictedMethod === 'DRAW' &&
      aiResult.predictedWinnerId !== null
    ) {
      throw new BadRequestException('AI returned an invalid winner for a draw');
    }

    const matchupSnapshot = {
      event: {
        externalId: fight.event.externalId,
        name: fight.event.name,
        startAt: fight.event.startAt,
      },
      fight: {
        externalId: fight.externalId,
        cardOrder: fight.cardOrder,
        cardSection: fight.cardSection,
        weightClass: fight.weightClass,
        scheduledRounds: fight.scheduledRounds,
        isTitleFight: fight.isTitleFight,
        isMainEvent: fight.isMainEvent,
      },
      fighterA: {
        externalId: fight.fighterAExternalId,
        name: fight.fighterAName,
        data: fight.fighterAData,
      },
      fighterB: {
        externalId: fight.fighterBExternalId,
        name: fight.fighterBName,
        data: fight.fighterBData,
      },
    };

    const expiresAt = new Date(Date.now() + 15 * 60 * 60 * 1000);

    return this.prisma.aIAnalysis.create({
      data: {
        fightId: fight.id,
        fighterAProbability: aiResult.fighterAProbability,
        fighterBProbability: aiResult.fighterBProbability,
        predictedWinnerId: aiResult.predictedWinnerId,
        predictedMethod: aiResult.predictedMethod,
        reason: aiResult.reason,
        matchupSnapshot,
        sources: Array.isArray((aiResult as any).sources)
          ? (aiResult as any).sources
          : [],
        sourceVersion: 'openai-v1',
        expiresAt,
      },
    });
  }

  async findLatest(fightId: string) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: fightId },
    });

    if (!fight) {
      throw new NotFoundException('Fight not found');
    }

    const analysis = await this.prisma.aIAnalysis.findFirst({
      where: { fightId },
      orderBy: { createdAt: 'desc' },
    });

    if (!analysis) {
      throw new NotFoundException('No analysis found for this fight');
    }

    return analysis;
  }

  async findValid(fightId: string) {
    return this.prisma.aIAnalysis.findFirst({
      where: {
        fightId,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findAllForFight(fightId: string) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: fightId },
    });

    if (!fight) {
      throw new NotFoundException('Fight not found');
    }

    return this.prisma.aIAnalysis.findMany({
      where: { fightId },
      orderBy: { createdAt: 'desc' },
    });
  }
}