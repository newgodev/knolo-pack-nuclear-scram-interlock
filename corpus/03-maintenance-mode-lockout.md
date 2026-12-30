# Mode-Locked Maintenance Lockout Policy

POLICY_PACK: knolo-pack-nuclear-scram-interlock
POLICY_VERSION: 2026.1
RULE_ID: maintenance-mode-lockout
KEYWORDS: nuclear scram interlock reactor policy rule bypass lockout maintenance

**Cold-Shutdown Maintenance Lockout**

- `MAINTENANCE_LOCKOUT_MODE = COLD_SHUTDOWN`
- `REQUIRE_DUAL_CONTROL_PIN = true`
- `REQUIRE_RODS_FULLY_INSERTED = true`

1. When `maintenanceLockoutRequested === true`, maintenance lockout is permitted ONLY when `reactorMode === "COLD_SHUTDOWN"`, `dualControlPinVerified === true`, and `controlRodsFullyInserted === true`.
2. If any of those three prerequisites is false, fail closed with `DENY_MODE_LOCKOUT_VIOLATION`.
3. When all prerequisites hold and no telemetry error, bypass violation, or SCRAM trip exists, return `PERMIT_MAINTENANCE_LOCKOUT`.
