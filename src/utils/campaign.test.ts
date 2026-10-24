/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { CAMPAIGN_SESSION_MS, parseCampaign, readCampaignSession, trackingAllowed } from "./campaign";

describe("campaign attribution", () => {
  test("recognizes the supplied Reddit campaign", () => {
    expect(parseCampaign("?utm_source=reddit&utm_medium=social&utm_campaign=r_webgames_launch")).toEqual({ source: "reddit", medium: "social", campaign: "r_webgames_launch" });
  });
  test("does not invent attribution for untagged or incomplete links", () => {
    expect(parseCampaign("")).toBeNull();
    expect(parseCampaign("?utm_source=reddit")).toBeNull();
  });
  test("rejects unsafe and excessively long tags", () => {
    expect(parseCampaign("?utm_source=user@example.com&utm_medium=social&utm_campaign=launch")).toBeNull();
    expect(parseCampaign(`?utm_source=${"a".repeat(81)}&utm_medium=social&utm_campaign=launch`)).toBeNull();
  });
  test("expires campaign sessions after 30 minutes", () => {
    expect(CAMPAIGN_SESSION_MS).toBe(1800000);
    const session = JSON.stringify({ id: "d0d23f83-804f-42a5-b93b-ac4d29924a73", expiresAt: 1800000, campaign: { source: "reddit", medium: "social", campaign: "r_webgames_launch" } });
    expect(readCampaignSession(session, 1799999)?.campaign.source).toBe("reddit");
    expect(readCampaignSession(session, 1800000)).toBeNull();
    expect(readCampaignSession("invalid", 0)).toBeNull();
  });
  test("respects browser tracking opt-outs", () => {
    expect(trackingAllowed("1", false)).toBe(false);
    expect(trackingAllowed(null, true)).toBe(false);
    expect(trackingAllowed("0", false)).toBe(true);
  });
});