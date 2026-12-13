import { supabase } from "@/integrations/supabase/client";
import {
  CAMPAIGN_SESSION_MS,
  parseCampaign,
  readCampaignSession,
  trackingAllowed,
} from "./campaign";

const STORAGE_KEY = "chromoweave.campaign.session.v1";
let sessionPromise: Promise<string | null> | null = null;
let sessionExpiresAt = 0;

function allowed() {
  return trackingAllowed(
    navigator.doNotTrack,
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true,
  );
}

export function initializeCampaignTracking(): Promise<string | null> {
  if (typeof window === "undefined" || !allowed()) return Promise.resolve(null);
  if (sessionPromise && Date.now() < sessionExpiresAt) return sessionPromise;
  sessionExpiresAt = Date.now() + CAMPAIGN_SESSION_MS;
  sessionPromise = (async () => {
    let stored = null;
    try {
      stored = readCampaignSession(sessionStorage.getItem(STORAGE_KEY), Date.now());
    } catch {
      /* Storage may be blocked. */
    }
    const campaign = parseCampaign(window.location.search);
    if (stored && (!campaign || JSON.stringify(campaign) === JSON.stringify(stored.campaign))) {
      sessionExpiresAt = stored.expiresAt;
      return stored.id;
    }
    if (!campaign) return null;
    const { data, error } = await supabase.rpc("begin_campaign_session", {
      p_source: campaign.source,
      p_medium: campaign.medium,
      p_campaign: campaign.campaign,
    });
    if (error || typeof data !== "string") return null;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ id: data, expiresAt: sessionExpiresAt, campaign }),
      );
    } catch {
      /* Tracking never blocks gameplay. */
    }
    return data;
  })().catch(() => null);
  return sessionPromise;
}

export function startCampaignAttempt(levelId: string) {
  const attemptId = crypto.randomUUID();
  const started = initializeCampaignTracking()
    .then(async (sessionId) => {
      if (!sessionId || !allowed()) return null;
      const { data, error } = await supabase.rpc("record_campaign_event", {
        p_session_id: sessionId,
        p_event_name: "game_start",
        p_attempt_id: attemptId,
        p_level_id: levelId,
      });
      return !error && data === true ? sessionId : null;
    })
    .catch(() => null);
  let completed = false;
  return {
    complete() {
      if (completed) return;
      completed = true;
      void started
        .then(async (sessionId) => {
          if (!sessionId || !allowed()) return;
          await supabase.rpc("record_campaign_event", {
            p_session_id: sessionId,
            p_event_name: "puzzle_complete",
            p_attempt_id: attemptId,
            p_level_id: levelId,
          });
        })
        .catch(() => {
          /* Optional analytics must not interrupt play. */
        });
    },
  };
}
