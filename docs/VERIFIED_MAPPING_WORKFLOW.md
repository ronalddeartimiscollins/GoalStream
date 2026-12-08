# Verified Team & Competition Mapping Workflow

## Goals
- Link GoalStream records to API-Football IDs only when identity is supported by an exact normalized name + country match or an explicit administrator decision.
- Never guess a provider ID from a partial name, league membership, crest, or country alone.
- Preserve unresolved records as unmapped and keep fixtures importable by creating a separate provider-identified record when no safe candidate exists.
- Keep an auditable queue for ambiguous and country-conflicting candidates.

## Runtime behavior
- The quota-aware `sync-football` upcoming-fixture job remains the only source of new provider identities in this workflow. No per-team API-Football searches are added.
- A unique exact name + country candidate is mapped automatically and recorded as `auto_mapped`.
- Multiple exact candidates are not mapped; the fixture is skipped and the candidates are queued for administrator review.
- Same-name candidates with a country mismatch are queued for review, while a distinct provider-ID record is retained so the provider fixture can still be represented without corrupting the existing GoalStream identity.
- No candidate means the provider entity is stored as a new provider-identified record; no existing record is guessed.
- Approved and rejected decisions are terminal and are not overwritten by later syncs.

## Administrator review
- The Admin Control Room loads pending items from the private `team_mapping_reviews` table through `team-mapping-admin`.
- The function validates the caller's Supabase session and `user_roles.role = admin` before returning or mutating review items.
- Approval is restricted to a candidate already stored on that review, rejects provider IDs already assigned to another record, and refuses to overwrite a different existing provider ID.
- Rejection closes the review but leaves the GoalStream entity unmapped.
- The review table has RLS enabled and no browser-role grants or policies; only the service role used server-side can access it.

## Quota and production safety
- This workflow adds no API-Football endpoint calls. It only processes provider identities already present in the existing global upcoming-fixtures response.
- The existing shared 25-request daily safety budget remains in force.
- The schema change is limited to the private review queue; it does not rewrite existing team/competition mappings or fixture data.
- Existing mapping IDs are never bulk-modified by this migration.

## Verification checklist
1. Apply the migration and deploy the `team-mapping-admin` Edge Function after merge.
2. Confirm anonymous and ordinary authenticated clients cannot select or mutate `team_mapping_reviews`.
3. Confirm an admin can list pending reviews, approve a listed candidate, and reject a review.
4. Confirm a duplicate provider ID or a target already mapped to a different provider ID is rejected.
5. On the next scheduled upcoming-fixture sync, inspect the returned mapping counters and queued reviews.
6. Compare mapping changes against the provider fixture response; do not claim all 676 unmapped teams are resolved until independently measured.
