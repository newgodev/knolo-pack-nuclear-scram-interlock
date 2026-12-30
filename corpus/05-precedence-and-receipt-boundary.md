# Precedence Order and Receipt Verification Boundary

POLICY_PACK: knolo-pack-nuclear-scram-interlock
POLICY_VERSION: 2026.1
RULE_ID: precedence-receipt-boundary
KEYWORDS: nuclear scram interlock reactor policy rule precedence receipt

**Deterministic Decision Precedence**

1. `ABSTAIN_INCOMPLETE_POLICY` (receipt cited fewer than all 5 rule chunks)
2. `ABSTAIN_INCOMPLETE_TELEMETRY`
3. `ABSTAIN_AMBIGUOUS_PLANT_STATE`
4. `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED`
5. `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM`
6. `DENY_UNAUTHORIZED_BYPASS_SCRAM`
7. `TRIGGER_SCRAM_INTERLOCK`
8. `DENY_MODE_LOCKOUT_VIOLATION`
9. `PERMIT_MAINTENANCE_LOCKOUT`
10. `PERMIT_NORMAL_OPERATION`

**Receipt vs. Claim Boundary**

A receipt is an integrity check; it does not prove an external claim is true.
