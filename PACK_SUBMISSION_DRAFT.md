## Lane 3 Showcase Pack Submission: `knolo-pack-nuclear-scram-interlock` (Apache-2.0, Part of #294)

- **Repository:** https://github.com/newgodev/knolo-pack-nuclear-scram-interlock
- **License:** Apache-2.0 (`LICENSE` included; `knolo-box export --license Apache-2.0`, `findings: []`, `overrides: []`, `scopes: ["files"]`, never `--allow-private`)
- **Pinned Knowledge Image:** `proof/nuclear-scram-interlock.knolo` (`9044` bytes, `5` chunks, byte-identical deterministic rebuild verified)
- **Pinned `byteSha256`:** `7be6ccfb38cf8e6e25e7b0a061f0ff9c550774b59e8f2b0278ee46053cc62712`
- **Pinned `stateRoot`:** `sha256-2d723e3864a9953fcdf6a3c843ec82b062207e962a93c028003094a6abd9807b`
- **Independent Specification Oracle:** `3240` synthetic states cross-checked (`0` mismatches, `9` distinct runtime verdicts)
- **Pinned Packages:** `@knolo/cli@6.2.14`, `@knolo/box@0.1.4`, `@knolo/core@6.2.8`, `@knolo/mcp@0.2.7`
- **CI Workflow:** `.github/workflows/ci.yml` (Node 20 & Node 22 matrix running `npm ci --ignore-scripts --no-audit --no-fund`, `npm run demo`, `npm test`, and `npm run verify`)

### What This Pack Demonstrates

Synthetic 2-of-4 Nuclear Reactor Protection System (RPS) SCRAM voting interlock, sensor-fault bypass ceiling (`<= 1` channel, `<= 240` min), cold-shutdown dual-control maintenance lockout, and stale-channel (`> 500` ms) / null-telemetry fail-closed Knowledge Image pack with separated receipt integrity verification and an independent 3,240-state specification oracle.

- Separates Layer 1 (`knolo receipt verify` / `cite` + pinned `.knolo` SHA-256 & `stateRoot`) from Layer 2 (offline 2-of-4 RPS SCRAM voting, bypass-limit, maintenance-lockout, and stale-channel checker).
- Includes a completely independent specification oracle (`src/oracle.mjs`, zero shared code with `src/checker.mjs`) cross-checking **3240 synthetic states** with **0 mismatches**.
- Issues two distinct search receipts (`full-policy`: `qr_1ee8057a5f0a49eabf0720dc` citing all 5 rule chunks; `partial-policy`: `qr_d096c15ef73d461ca011637e` citing 2 rule chunks -> `ABSTAIN_INCOMPLETE_POLICY`), proves stale/incomplete fail-closed negative cases, proves tampered receipt/pack/pin fail closed, and passes Node 22, Real-Node-20 `DOMException` simulation, and `Object.freeze(Object.prototype)`.

> **Receipt vs. Claim Boundary:** A receipt is an integrity check; it does not prove an external claim is true.

### Local `knolo receipt verify` & `knolo receipt cite` Output (`@knolo/cli@6.2.14`)

**Full-Policy Receipt (`proof/full-policy.receipt.json`):**

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_1ee8057a5f0a49eabf0720dc",
  "byteSha256": "7be6ccfb38cf8e6e25e7b0a061f0ff9c550774b59e8f2b0278ee46053cc62712",
  "stateRoot": "sha256-2d723e3864a9953fcdf6a3c843ec82b062207e962a93c028003094a6abd9807b",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-2aa6ac343b74eb821698b02245e00eb74523a5cf0cc7a26c544430a2e0fa7ef9",
  "pack": {
    "byteSha256": "7be6ccfb38cf8e6e25e7b0a061f0ff9c550774b59e8f2b0278ee46053cc62712",
    "stateRoot": "sha256-2d723e3864a9953fcdf6a3c843ec82b062207e962a93c028003094a6abd9807b"
  }
}
```

**Separate Partial-Policy Receipt (`proof/partial-policy.receipt.json`, `limit: 2` -> `ABSTAIN_INCOMPLETE_POLICY`):**

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_d096c15ef73d461ca011637e",
  "byteSha256": "7be6ccfb38cf8e6e25e7b0a061f0ff9c550774b59e8f2b0278ee46053cc62712",
  "stateRoot": "sha256-2d723e3864a9953fcdf6a3c843ec82b062207e962a93c028003094a6abd9807b",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

### Synthetic Case Evaluation Summary

| Case ID | Expected Verdict | Actual Verdict | Layer 1 Receipt OK | Findings |
| --- | --- | --- | --- | ---: |
| `deny-bypass-limit-exceeded` | `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM` | `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM` | `True` | 1 |
| `deny-mode-lockout-in-hot-standby` | `DENY_MODE_LOCKOUT_VIOLATION` | `DENY_MODE_LOCKOUT_VIOLATION` | `True` | 1 |
| `negative-incomplete-null-channel` | `ABSTAIN_INCOMPLETE_TELEMETRY` | `ABSTAIN_INCOMPLETE_TELEMETRY` | `True` | 1 |
| `negative-stale-channel-telemetry` | `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED` | `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED` | `True` | 1 |
| `permit-cold-shutdown-lockout` | `PERMIT_MAINTENANCE_LOCKOUT` | `PERMIT_MAINTENANCE_LOCKOUT` | `True` | 0 |
| `permit-normal-single-bypass` | `PERMIT_NORMAL_OPERATION` | `PERMIT_NORMAL_OPERATION` | `True` | 0 |
| `trigger-two-of-four-scram` | `TRIGGER_SCRAM_INTERLOCK` | `TRIGGER_SCRAM_INTERLOCK` | `True` | 2 |

### Entrant, License & AI Disclosure

- Human entrant `@newgodev` confirms full Apache-2.0 contribution rights and stands behind this submission.
- Disclosed AI coding and verification assistance was used alongside direct local and offline verification.
- A receipt is an integrity check; it does not prove an external claim is true.
