import { z } from "zod";

const tag = z.string().regex(/^[a-z0-9_-]{1,80}$/);
export const campaignSchema = z.object({ source: tag, medium: tag, campaign: tag });
export type Campaign = z.infer<typeof campaignSchema>;
export const CAMPAIGN_SESSION_MS = 30 * 60 * 1000;
export const campaignSessionSchema = z.object({
  id: z.uuid(),
  expiresAt: z.number().finite(),
  campaign: campaignSchema,
});

export function parseCampaign(search: string): Campaign | null {
  const params = new URLSearchParams(search);
  const parsed = campaignSchema.safeParse({
    source: params.get("utm_source")?.trim().toLowerCase(),
    medium: params.get("utm_medium")?.trim().toLowerCase(),
    campaign: params.get("utm_campaign")?.trim().toLowerCase(),
  });
  return parsed.success ? parsed.data : null;
}

export function readCampaignSession(raw: string | null, now: number) {
  try {
    const parsed = campaignSessionSchema.safeParse(JSON.parse(raw ?? "null"));
    return parsed.success &&
      parsed.data.expiresAt > now &&
      parsed.data.expiresAt <= now + CAMPAIGN_SESSION_MS
      ? parsed.data
      : null;
  } catch {
    return null;
  }
}

export function trackingAllowed(dnt: string | null, globalPrivacyControl: boolean) {
  return dnt !== "1" && !globalPrivacyControl;
}
