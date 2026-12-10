import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

@Injectable()
export class UfcCalendarService {
  private readonly logger = new Logger(UfcCalendarService.name);
  private readonly baseUrl = 'https://api.ufcalendar.com/v1';

  private requestQueue: Promise<void> = Promise.resolve();
  private lastRequestAt = 0;
  private readonly minimumRequestIntervalMs = 6100;

  private getApiKey(): string {
    const apiKey = process.env.UFCALENDAR_API_KEY;

    if (!apiKey) {
      throw new InternalServerErrorException(
        'UFCalendar API key is not configured.',
      );
    }

    return apiKey;
  }

  private async waitForRateLimit(): Promise<void> {
    const previousRequest = this.requestQueue;

    let release!: () => void;

    this.requestQueue = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previousRequest;

    try {
      const elapsed = Date.now() - this.lastRequestAt;
      const remaining = this.minimumRequestIntervalMs - elapsed;

      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }

      this.lastRequestAt = Date.now();
    } finally {
      release();
    }
  }

  async get<T = unknown>(
    endpoint: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${endpoint}`);

    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    await this.waitForRateLimit();

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.getApiKey()}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(20000),
      });

      if (response.status === 429) {
        this.logger.warn('UFCalendar API rate limit reached.');
        throw new ServiceUnavailableException(
          'UFCalendar rate limit reached. Try again later.',
        );
      }

      if (!response.ok) {
        const errorBody = await response.text();

        this.logger.error(
          `UFCalendar request failed (${response.status}): ${errorBody}`,
        );

        throw new BadGatewayException(
          `UFCalendar API returned status ${response.status}.`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (
        error instanceof BadGatewayException ||
        error instanceof ServiceUnavailableException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      this.logger.error(
        `UFCalendar request error: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );

      throw new BadGatewayException(
        'Could not communicate with UFCalendar.',
      );
    }
  }

  getEvents(params?: {
    org?: string;
    status?: string;
    limit?: number;
    cursor?: string;
  }) {
    return this.get('/events', params);
  }

  getEvent(eventIdOrSlug: string) {
    return this.get(`/events/${encodeURIComponent(eventIdOrSlug)}`);
  }

  getFighter(fighterIdOrSlug: string) {
    return this.get(`/fighters/${encodeURIComponent(fighterIdOrSlug)}`);
  }

  getFight(fightId: string | number) {
    return this.get(`/fights/${encodeURIComponent(String(fightId))}`);
  }
}