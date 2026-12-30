# Stale Channel Telemetry and Incomplete Plant Log Policy

POLICY_PACK: knolo-pack-nuclear-scram-interlock
POLICY_VERSION: 2026.1
RULE_ID: stale-channel-incomplete-log
KEYWORDS: nuclear scram interlock reactor policy rule stale incomplete

**Telemetry Freshness and Completeness**

- `MAX_CHANNEL_AGE_MS = 500`

1. If any required channel (`CH-A`..`CH-D`) is missing, duplicated, or reports `state === null` or `ageMs === null`, fail closed with `ABSTAIN_INCOMPLETE_TELEMETRY`.
2. If `reactorMode === "POWER_OPERATION"` while `controlRodsFullyInserted === true`, the telemetry log is physically contradictory and MUST fail closed with `ABSTAIN_AMBIGUOUS_PLANT_STATE`.
3. If any channel has `ageMs > 500`, fail closed with `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED`.
