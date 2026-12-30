# Two-of-Four Reactor Protection System SCRAM Voting Policy

POLICY_PACK: knolo-pack-nuclear-scram-interlock
POLICY_VERSION: 2026.1
RULE_ID: scram-two-of-four-voting
KEYWORDS: nuclear scram interlock reactor policy rule voting trip

**2-of-4 SCRAM Voting Interlock**

- `CHANNELS_REQUIRED = 4`
- `SCRAM_TRIP_VOTE_THRESHOLD = 2`
- `FAULT_COUNTS_AS_TRIP_WHEN_UNBYPASSED = true`

1. The Reactor Protection System monitors four independent channels (`CH-A`, `CH-B`, `CH-C`, `CH-D`).
2. Every channel in state `TRIP` contributes one trip vote. Every channel in state `FAULT` that is not placed in authorized `BYPASSED` state contributes one fail-safe trip vote.
3. If `effectiveTripVotes >= 2`, the offline checker MUST return `TRIGGER_SCRAM_INTERLOCK`.
