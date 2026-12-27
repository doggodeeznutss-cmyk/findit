import { randomUUID } from 'node:crypto';

export type IngestProvider = 'all' | 'osm' | 'google' | 'websites';

export type RunSummary = {
  trigger: 'schedule' | 'manual';
  provider: IngestProvider;
  startedAt: string;
  finishedAt: string;
  tasksDone: number;
  tasksFailed: number;
  businessesAdded: number;
  businessesUpdated: number;
  productsAdded: number;
  productsUpdated: number;
  dealsFound: number;
  requests: number;
  errors: string[];
};

const now = () => new Date().toISOString();

export async function runIngestCycle(opts: { trigger: 'schedule' | 'manual'; provider?: IngestProvider; city?: string; limit?: number }): Promise<RunSummary> {
  return {
    trigger: opts.trigger, provider: opts.provider ?? 'all', startedAt: now(), finishedAt: now(),
    tasksDone: 0, tasksFailed: 0, businessesAdded: 0, businessesUpdated: 0,
    productsAdded: 0, productsUpdated: 0, dealsFound: 0, requests: 0, errors: [],
  };
}

export function retryFailed(): number {
  return 0;
}

export function getIngestStatus() {
  return {
    enabled: false,
    running: false,
    serverTime: now(),
    settings: {
      dailyCapOsm: 0, dailyCapGoogle: 0, dailyCapWebsites: 0,
      rescanOsmDays: 30, rescanGoogleDays: 60, rescanWebsitesHours: 24, googleCostPer1000Usd: 0,
    },
    townCount: 0,
    categoryCount: 0,
    providers: [],
    totals: { autoBusinesses: 0, autoProducts: 0, autoDeals: 0, autoImages: 0, sourceRecords: 0 },
    recentRuns: [],
    recentBusinesses: [],
    errors: [],
  };
}

export type IngestStatus = ReturnType<typeof getIngestStatus>;

export function startIngestionScheduler(): void {
  // no-op stub
}
