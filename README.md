# knolo-pack-nuclear-scram-interlock

Synthetic 2-of-4 Nuclear Reactor Protection System (RPS) SCRAM voting interlock, sensor-fault bypass ceiling (`<= 1` channel, `<= 240` min), cold-shutdown dual-control maintenance lockout, and stale-channel (`> 500` ms) / null-telemetry fail-closed Knowledge Image pack with separated receipt integrity verification and an independent 3,240-state specification oracle.

> **Receipt vs. Claim Boundary:** A receipt is an integrity check; it does not prove an external claim is true.

## Pinned Knowledge Image & Tool Versions

- **License:** Apache-2.0 (`LICENSE`; exported with `knolo-box export --license Apache-2.0`, `findings: []`, `overrides: []`, `scopes: ["files"]`, never `--allow-private`)
- **Knowledge Image:** `proof/nuclear-scram-interlock.knolo` (`9044` bytes, `5` rule chunks, byte-identical deterministic rebuild verified)
- **Pinned `byteSha256`:** `7be6ccfb38cf8e6e25e7b0a061f0ff9c550774b59e8f2b0278ee46053cc62712`
- **Pinned `stateRoot`:** `sha256-2d723e3864a9953fcdf6a3c843ec82b062207e962a93c028003094a6abd9807b`
- **Independent Specification Oracle:** `3240` synthetic states cross-checked (`0` mismatches, `9` distinct runtime verdicts)
- **Pinned Packages:** `@knolo/cli@6.2.14`, `@knolo/box@0.1.4`, `@knolo/core@6.2.8`, `@knolo/mcp@0.2.7`

## Architecture (Separated Layers)

1. **Layer 1 (`src/knolo-harness.mjs`):** Builds and exports the Apache-2.0 Knowledge Image via `@knolo/box@0.1.4`, executes two separate offline `@knolo/mcp@0.2.7` stdio searches (`full-policy` with `limit: 8` citing all 5 rule chunks and `partial-policy` with `limit: 2` citing 2 rule chunks -- each with its own distinct `qr_` receipt), and verifies/cites redacted bundles via `@knolo/cli@6.2.14`.
2. **Layer 2 (`src/checker.mjs` + `src/safe-input.mjs`):** Pure deterministic offline checker with fail-closed validation (rejects revoked Proxies, Real-Node-20 stripped `DOMException`, `WeakRef`, `FinalizationRegistry`, `URL`, `URLSearchParams`, rejected `Promise`, sparse arrays, `-0`, `NaN`, `Infinity`, and `__proto__` with zero `Object.prototype` writes).
3. **Independent Oracle (`src/oracle.mjs`):** Zero shared code with `src/checker.mjs`; exhaustively cross-checks `3240` discrete states with `0` mismatches.

## Quickstart (Offline, Zero Network Calls)

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo
npm test
npm run verify
```

To rebuild `proof/nuclear-scram-interlock.knolo` and proof artifacts from scratch:

```sh
npm run build
npm run verify
```

## Recorded `knolo receipt verify` and `knolo receipt cite` Output (`@knolo/cli@6.2.14`)

### Full-Policy Search Receipt (`proof/full-policy.receipt.json`)

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/full-policy.receipt.json --pack proof/nuclear-scram-interlock.knolo
```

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

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/full-policy.receipt.json --pack proof/nuclear-scram-interlock.knolo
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

### Separate Partial-Policy Search Receipt (`proof/partial-policy.receipt.json`)

Valid integrity receipt (`limit: 2`), demonstrating receipt-vs-claim separation (`ABSTAIN_INCOMPLETE_POLICY` in Layer 2):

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

## Synthetic Case Evaluation Summary (Layer 2 Offline Checker)

| Case ID | Expected Verdict | Actual Verdict | Layer 1 Receipt OK | Findings |
| --- | --- | --- | --- | ---: |
| `deny-bypass-limit-exceeded` | `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM` | `DENY_BYPASS_LIMIT_EXCEEDED_SCRAM` | `True` | 1 |
| `deny-mode-lockout-in-hot-standby` | `DENY_MODE_LOCKOUT_VIOLATION` | `DENY_MODE_LOCKOUT_VIOLATION` | `True` | 1 |
| `negative-incomplete-null-channel` | `ABSTAIN_INCOMPLETE_TELEMETRY` | `ABSTAIN_INCOMPLETE_TELEMETRY` | `True` | 1 |
| `negative-stale-channel-telemetry` | `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED` | `ABSTAIN_STALE_CHANNEL_FAIL_CLOSED` | `True` | 1 |
| `permit-cold-shutdown-lockout` | `PERMIT_MAINTENANCE_LOCKOUT` | `PERMIT_MAINTENANCE_LOCKOUT` | `True` | 0 |
| `permit-normal-single-bypass` | `PERMIT_NORMAL_OPERATION` | `PERMIT_NORMAL_OPERATION` | `True` | 0 |
| `trigger-two-of-four-scram` | `TRIGGER_SCRAM_INTERLOCK` | `TRIGGER_SCRAM_INTERLOCK` | `True` | 2 |

## License, Entrant & AI Disclosure

- **License:** Apache License 2.0 (see [`LICENSE`](LICENSE)).
- **Entrant & Disclosure:** Human entrant `@newgodev` confirms authorship and full rights to contribute all original work in this repository under Apache-2.0 and stands behind this submission. AI coding and verification assistance was used during development and testing; all Knowledge Image builds, receipt verifications, citations, tamper checks, oracle sweeps, and offline checker runs were executed and verified directly.
- **Boundary Statement:** A receipt is an integrity check; it does not prove an external claim is true.
