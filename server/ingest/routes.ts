import { Router } from 'express';
import { z } from 'zod';
import { HttpError, asyncHandler } from '../utils';
import { findCity } from '../../src/shared/catalog';
import { setSetting } from './common';
import { getIngestStatus, retryFailed, runIngestCycle } from './runner';

/** Mounted under /api/admin/ingest. The admin router already checks for an administrator. */
export const ingestRouter = Router();

function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}

ingestRouter.get('/status', (_req, res) => {
  res.json(getIngestStatus());
});

const settingsSchema = z
  .object({
    enabled: z.boolean().optional(),
    dailyCapOsm: z.number().int().min(0).max(5000).optional(),
    dailyCapGoogle: z.number().int().min(0).max(5000).optional(),
    dailyCapWebsites: z.number().int().min(0).max(2000).optional(),
    rescanOsmDays: z.number().int().min(1).max(90).optional(),
    rescanGoogleDays: z.number().int().min(1).max(180).optional(),
    rescanWebsitesHours: z.number().int().min(1).max(720).optional(),
  })
  .strict();

ingestRouter.patch('/settings', (req, res) => {
  const body = parse(settingsSchema, req.body ?? {});
  if (body.enabled !== undefined) setSetting('auto_enabled', body.enabled ? '1' : '0');
  if (body.dailyCapOsm !== undefined) setSetting('daily_cap_osm', body.dailyCapOsm);
  if (body.dailyCapGoogle !== undefined) setSetting('daily_cap_google', body.dailyCapGoogle);
  if (body.dailyCapWebsites !== undefined) setSetting('daily_cap_websites', body.dailyCapWebsites);
  if (body.rescanOsmDays !== undefined) setSetting('rescan_osm_days', body.rescanOsmDays);
  if (body.rescanGoogleDays !== undefined) setSetting('rescan_google_days', body.rescanGoogleDays);
  if (body.rescanWebsitesHours !== undefined) setSetting('rescan_websites_hours', body.rescanWebsitesHours);
  res.json(getIngestStatus());
});

const runSchema = z
  .object({
    provider: z.enum(['all', 'osm', 'google', 'websites']).optional().default('all'),
    city: z.string().trim().min(1).max(80).optional(),
    limit: z.number().int().min(1).max(12).optional(),
    resumeGoogle: z.boolean().optional(),
  })
  .strict();

ingestRouter.post(
  '/run',
  asyncHandler(async (req, res) => {
    const body = parse(runSchema, req.body ?? {});
    if (body.city && !findCity(body.city)) throw new HttpError(400, 'UNKNOWN_CITY', 'Choose a town from the list.');
    if (body.resumeGoogle) {
      setSetting('google_paused', '0');
      setSetting('google_last_error', '');
    }
    const summary = await runIngestCycle({ trigger: 'manual', provider: body.provider, city: body.city, limit: body.limit });
    res.json({ summary, status: getIngestStatus() });
  }),
);

ingestRouter.post('/retry', (_req, res) => {
  const reset = retryFailed();
  res.json({ reset, status: getIngestStatus() });
});
