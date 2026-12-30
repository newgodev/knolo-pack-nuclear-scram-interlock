# Sensor-Fault Channel Bypass Limits Policy

POLICY_PACK: knolo-pack-nuclear-scram-interlock
POLICY_VERSION: 2026.1
RULE_ID: sensor-fault-bypass-limits
KEYWORDS: nuclear scram interlock reactor policy rule bypass lockout

**Sensor-Fault Bypass Ceilings**

- `MAX_BYPASSED_CHANNELS = 1`
- `MAX_BYPASS_DURATION_MIN = 240`

1. At most one channel may be in `BYPASSED` state at any time. If `bypassCount > 1`, fail closed with `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM`.
2. If any bypassed channel has `bypassDurationMin > 240`, fail closed with `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM`.
3. Channel bypass requires `bypassAuthorized === true` and `reactorMode !== "POWER_TRANSITION"`. Otherwise fail closed with `DENY_UNAUTHORIZED_BYPASS_SCRAM`.
