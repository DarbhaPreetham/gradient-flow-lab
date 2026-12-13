import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_SESSION_MS,
  parseCampaign,
  readCampaignSession,
  trackingAllowed,
} from "./campaign";

describe("campaign attribution", () => {
  test("recognizes the supplied Reddit campaign", () => {
    assert.deepEqual(
      parseCampaign("?utm_source=reddit&utm_medium=social&utm_campaign=r_webgames_launch"),
      { source: "reddit", medium: "social", campaign: "r_webgames_launch" },
    );
  });
  test("does not invent attribution for untagged or incomplete links", () => {
    assert.equal(parseCampaign(""), null);
    assert.equal(parseCampaign("?utm_source=reddit"), null);
  });
  test("rejects unsafe and excessively long tags", () => {
    assert.equal(
      parseCampaign("?utm_source=user@example.com&utm_medium=social&utm_campaign=launch"),
      null,
    );
    assert.equal(
      parseCampaign(`?utm_source=${"a".repeat(81)}&utm_medium=social&utm_campaign=launch`),
      null,
    );
  });
  test("expires campaign sessions after 30 minutes", () => {
    assert.equal(CAMPAIGN_SESSION_MS, 1800000);
    const session = JSON.stringify({
      id: "d0d23f83-804f-42a5-b93b-ac4d29924a73",
      expiresAt: 1800000,
      campaign: { source: "reddit", medium: "social", campaign: "r_webgames_launch" },
    });
    assert.equal(readCampaignSession(session, 1799999)?.campaign.source, "reddit");
    assert.equal(readCampaignSession(session, 1800000), null);
    assert.equal(readCampaignSession("invalid", 0), null);
  });
  test("respects browser tracking opt-outs", () => {
    assert.equal(trackingAllowed("1", false), false);
    assert.equal(trackingAllowed(null, true), false);
    assert.equal(trackingAllowed("0", false), true);
  });
});
