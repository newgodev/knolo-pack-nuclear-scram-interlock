// Independent nuclear RPS SCRAM interlock specification oracle.
// Shares zero code with src/checker.mjs.
// Apache-2.0.
import assert from 'node:assert/strict';

export function oracleVerdict(spec) {
  const chs = spec.channels;
  if (chs.length !== 4) return 'ABSTAIN_INCOMPLETE_TELEMETRY';
  const ids = new Set();
  for (const c of chs) {
    if (c.state === null || c.ageMs === null) return 'ABSTAIN_INCOMPLETE_TELEMETRY';
    ids.add(c.channelId);
  }
  if (ids.size !== 4) return 'ABSTAIN_INCOMPLETE_TELEMETRY';
  if (spec.reactorMode === 'POWER_OPERATION' && spec.controlRodsFullyInserted) {
    return 'ABSTAIN_AMBIGUOUS_PLANT_STATE';
  }
  if (chs.some((c) => c.ageMs > 500)) return 'ABSTAIN_STALE_CHANNEL_FAIL_CLOSED';

  let bypassCnt = 0;
  let bypassOverDur = false;
  let votes = 0;
  for (const c of chs) {
    if (c.state === 'BYPASSED') {
      bypassCnt += 1;
      if (c.bypassDurationMin > 240) bypassOverDur = true;
    } else if (c.state === 'TRIP' || c.state === 'FAULT') {
      votes += 1;
    }
  }
  if (bypassCnt > 1 || bypassOverDur) return 'DENY_BYPASS_LIMIT_EXCEEDED_SCRAM';
  if (bypassCnt > 0 && (!spec.bypassAuthorized || spec.reactorMode === 'POWER_TRANSITION')) {
    return 'DENY_UNAUTHORIZED_BYPASS_SCRAM';
  }
  if (votes >= 2) return 'TRIGGER_SCRAM_INTERLOCK';
  if (spec.maintenanceLockoutRequested) {
    if (
      spec.reactorMode !== 'COLD_SHUTDOWN' ||
      !spec.dualControlPinVerified ||
      !spec.controlRodsFullyInserted
    ) {
      return 'DENY_MODE_LOCKOUT_VIOLATION';
    }
    return 'PERMIT_MAINTENANCE_LOCKOUT';
  }
  return 'PERMIT_NORMAL_OPERATION';
}

export function runExhaustiveOracle(assembledPolicy, evaluateFn) {
  let checked = 0;
  let mismatches = 0;
  const verdictsSeen = new Set();

  const modes = ['POWER_OPERATION', 'POWER_TRANSITION', 'HOT_STANDBY', 'COLD_SHUTDOWN'];
  const chAStates = ['OK', 'TRIP', 'FAULT'];
  const chBS = ['OK', 'TRIP', 'BYPASSED'];
  const chCS = ['OK', 'BYPASSED', null];
  const authDurCombos = [
    { auth: true, dur: 240 },
    { auth: false, dur: 240 },
    { auth: true, dur: 241 },
  ];
  const maintPinRodsCombos = [
    { maint: false, pin: false, rods: false },
    { maint: false, pin: false, rods: true },
    { maint: true, pin: true, rods: true },
    { maint: true, pin: false, rods: true },
    { maint: true, pin: true, rods: false },
  ];
  const ageOpts = [500, 501];

  // 4 * 3 * 3 * 3 * 3 * 5 * 2 = 3,240 states
  for (const mode of modes) {
    for (const stA of chAStates) {
      for (const stB of chBS) {
        for (const stC of chCS) {
          for (const ad of authDurCombos) {
            for (const mpr of maintPinRodsCombos) {
              for (const age of ageOpts) {
                const tc = {
                  caseId: `nuc-o-${checked}`,
                  reactorMode: mode,
                  bypassAuthorized: ad.auth,
                  maintenanceLockoutRequested: mpr.maint,
                  dualControlPinVerified: mpr.pin,
                  controlRodsFullyInserted: mpr.rods,
                  channels: [
                    { channelId: 'CH-A', state: stA, ageMs: 100, bypassDurationMin: 0 },
                    {
                      channelId: 'CH-B',
                      state: stB,
                      ageMs: 120,
                      bypassDurationMin: stB === 'BYPASSED' ? ad.dur : 0,
                    },
                    {
                      channelId: 'CH-C',
                      state: stC,
                      ageMs: age,
                      bypassDurationMin: stC === 'BYPASSED' ? ad.dur : 0,
                    },
                    { channelId: 'CH-D', state: 'OK', ageMs: 110, bypassDurationMin: 0 },
                  ],
                };
                const expected = oracleVerdict(tc);
                const actual = evaluateFn(assembledPolicy, tc).verdict;
                verdictsSeen.add(actual);
                if (actual !== expected) mismatches += 1;
                checked += 1;
              }
            }
          }
        }
      }
    }
  }

  assert.equal(mismatches, 0, `Oracle found ${mismatches} mismatch(es) across ${checked} states`);
  assert.equal(verdictsSeen.size, 9, `Expected all 9 runtime verdicts exercised, got ${verdictsSeen.size}`);
  return { statesChecked: checked, mismatches, distinctVerdicts: verdictsSeen.size };
}
