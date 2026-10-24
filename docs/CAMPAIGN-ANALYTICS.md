# Campaign analytics

Use this link in the existing Reddit post or a comment:

https://chromoweave.app/?utm_source=reddit&utm_medium=social&utm_campaign=r_webgames_launch

Tracking begins only after the updated app is published. It cannot attribute previous visits retroactively. Existing Lovable visitor analytics remain separate; these private records are not automatically added to that dashboard.

## Recorded events

- `campaign_visit`: one new tagged session.
- `game_start`: each new puzzle board, including resets and next-level navigation. Opening the tutorial does not add a start.
- `puzzle_complete`: one completion per attempt, linked to its start.

Sessions last 30 minutes and survive a reload in the same tab. These are session counts, not unique people or verified gameplay. Untagged visits start no new campaign session. Do Not Track and Global Privacy Control disable collection. No account identifiers, full URLs, IPs, device fingerprints, or free-form UTM content are stored. Only source, medium, and campaign tags containing letters, numbers, hyphens, or underscores (up to 80 characters) are accepted.

## Private reporting

Read `campaign_sessions` and `campaign_events` through trusted Lovable Cloud access only. Browsers have no table read or direct write permissions. Do not grant these tables public access.

```sql
SELECT s.source, s.medium, s.campaign,
  count(*) FILTER (WHERE e.event_name = 'campaign_visit') AS visits,
  count(*) FILTER (WHERE e.event_name = 'game_start') AS puzzle_starts,
  count(*) FILTER (WHERE e.event_name = 'puzzle_complete') AS puzzles_completed,
  count(DISTINCT s.id) FILTER (WHERE e.event_name = 'game_start') AS sessions_that_started,
  count(DISTINCT s.id) FILTER (WHERE e.event_name = 'puzzle_complete') AS sessions_that_completed
FROM public.campaign_sessions s
JOIN public.campaign_events e ON e.session_id = s.id
WHERE s.created_at >= now() - interval '30 days'
GROUP BY s.source, s.medium, s.campaign;
```

Anonymous ingestion uses narrow security-definer RPCs, validated fields, unguessable server-issued session capabilities, duplicate constraints, expiration, and a 100-event per-session cap. This does not prevent bots from creating sessions: treat totals as self-reported analytics, not authoritative evidence or unique-user counts. Records remain until deleted by trusted backend access; the 30-minute lifetime limits attribution, not database retention. Preview QA can create test records and should be excluded when preparing production reports.