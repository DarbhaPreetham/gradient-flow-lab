# Campaign tracking

- Capture the Reddit campaign tags when players open a tagged link.
- Record campaign visits, puzzle starts (including resets and next levels), and puzzle completions.
- Keep reports private in Lovable Cloud; do not collect emails, account IDs, full URLs, or cross-visit identifiers.
- Use a short-lived session, respect browser tracking opt-outs, and keep tracking failures from interrupting play.
- Test attribution, duplicate prevention, and a real puzzle completion. Update the privacy documentation.

## Technical details
- Use a narrowly scoped, validated database RPC for anonymous, write-only event ingestion with database-enforced bounds and deduplication.
- Keep campaign attribution in session storage with a 30-minute lifetime. Existing visitor analytics remain separate.
- No GA4 integration or new reporting page; campaign reports can be queried privately through Lovable Cloud.
- Publishing is not included in this request.