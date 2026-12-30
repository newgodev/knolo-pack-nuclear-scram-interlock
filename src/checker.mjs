// Layer 2: Deterministic offline 2-of-4 nuclear reactor SCRAM voting,
// sensor-fault bypass ceiling, mode-locked maintenance lockout, and stale-channel checker.
// Apache-2.0.
import {
  EXPECTED_CHANNEL_IDS,
  RECEIPT_DISCLAIMER,
  VALID_CHANNEL_STATES,
  VALID_REACTOR_MODES,
} from './rules.mjs';
import {
  isPlainObjectSafe,
  safeArrayItem,
  safeArrayLength,
  safeBoolean,
  safeGet,
  safeNonEmptyString,
  safeNonNegInt,
} from './safe-input.mjs';

function failInput(reason) {
  return {
    ok: false,
    verdict: 'INVALID_INPUT_REJECTED',
    findings: [reason],
    disclaimer: RECEIPT_DISCLAIMER,
  };
}

export function evaluateNuclearCase(assembledPolicy, rawCase) {
  if (!isPlainObjectSafe(assembledPolicy)) return failInput('invalid-policy-object');
  const completeField = safeGet(assembledPolicy, 'complete');
  if (!completeField.ok || typeof completeField.value !== 'boolean') {
    return failInput('invalid-policy-complete-flag');
  }
  if (!completeField.value) {
    return {
      ok: true,
      verdict: 'ABSTAIN_INCOMPLETE_POLICY',
      findings: ['incomplete-cited-policy-chunks'],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }
  const paramsField = safeGet(assembledPolicy, 'params');
  if (!paramsField.ok || !isPlainObjectSafe(paramsField.value)) {
    return failInput('invalid-policy-params');
  }
  const params = paramsField.value;
  const maxBypassed = params.MAX_BYPASSED_CHANNELS ?? 1;
  const maxBypassDur = params.MAX_BYPASS_DURATION_MIN ?? 240;
  const tripThreshold = params.SCRAM_TRIP_VOTE_THRESHOLD ?? 2;
  const maxAgeMs = params.MAX_CHANNEL_AGE_MS ?? 500;

  if (!isPlainObjectSafe(rawCase)) return failInput('case-not-plain-object');

  const caseIdF = safeGet(rawCase, 'caseId');
  const caseId = safeNonEmptyString(caseIdF.value);
  if (!caseIdF.ok || !caseId.ok) return failInput('invalid-caseId');

  const modeF = safeGet(rawCase, 'reactorMode');
  const modeStr = safeNonEmptyString(modeF.value);
  if (!modeF.ok || !modeStr.ok || !VALID_REACTOR_MODES.has(modeStr.value)) {
    return failInput('invalid-reactorMode');
  }
  const reactorMode = modeStr.value;

  const bypassAuthF = safeGet(rawCase, 'bypassAuthorized');
  const bypassAuth = safeBoolean(bypassAuthF.value);
  if (!bypassAuthF.ok || !bypassAuth.ok) return failInput('invalid-bypassAuthorized');

  const maintReqF = safeGet(rawCase, 'maintenanceLockoutRequested');
  const maintReq = safeBoolean(maintReqF.value);
  if (!maintReqF.ok || !maintReq.ok) return failInput('invalid-maintenanceLockoutRequested');

  const dualPinF = safeGet(rawCase, 'dualControlPinVerified');
  const dualPin = safeBoolean(dualPinF.value);
  if (!dualPinF.ok || !dualPin.ok) return failInput('invalid-dualControlPinVerified');

  const rodsInF = safeGet(rawCase, 'controlRodsFullyInserted');
  const rodsIn = safeBoolean(rodsInF.value);
  if (!rodsInF.ok || !rodsIn.ok) return failInput('invalid-controlRodsFullyInserted');

  const channelsF = safeGet(rawCase, 'channels');
  if (!channelsF.ok) return failInput('missing-channels');
  const chLen = safeArrayLength(channelsF.value, 16);
  if (!chLen.ok) return failInput(`invalid-channels-${chLen.reason}`);

  const channels = [];
  const seenIds = new Set();
  let incompleteTelemetry = chLen.length !== EXPECTED_CHANNEL_IDS.length;
  for (let i = 0; i < chLen.length; i += 1) {
    const item = safeArrayItem(channelsF.value, i);
    if (!item.ok || !isPlainObjectSafe(item.value)) {
      return failInput(`invalid-channel-${i}`);
    }
    const idF = safeGet(item.value, 'channelId');
    const idStr = safeNonEmptyString(idF.value);
    if (!idF.ok || !idStr.ok || !EXPECTED_CHANNEL_IDS.includes(idStr.value)) {
      return failInput(`invalid-channel-id-${i}`);
    }
    if (seenIds.has(idStr.value)) {
      incompleteTelemetry = true;
    }
    seenIds.add(idStr.value);

    const stateF = safeGet(item.value, 'state');
    if (!stateF.ok) return failInput(`missing-channel-state-${i}`);
    let stateVal = null;
    if (stateF.value === null) {
      incompleteTelemetry = true;
    } else {
      const s = safeNonEmptyString(stateF.value);
      if (!s.ok || !VALID_CHANNEL_STATES.has(s.value)) {
        return failInput(`invalid-channel-state-${i}`);
      }
      stateVal = s.value;
    }

    const ageF = safeGet(item.value, 'ageMs');
    if (!ageF.ok) return failInput(`missing-channel-ageMs-${i}`);
    let ageVal = null;
    if (ageF.value === null) {
      incompleteTelemetry = true;
    } else {
      const a = safeNonNegInt(ageF.value);
      if (!a.ok) return failInput(`invalid-channel-ageMs-${i}`);
      ageVal = a.value;
    }

    const durF = safeGet(item.value, 'bypassDurationMin');
    if (!durF.ok) return failInput(`missing-channel-bypassDurationMin-${i}`);
    const dur = safeNonNegInt(durF.value);
    if (!dur.ok) return failInput(`invalid-channel-bypassDurationMin-${i}`);

    channels.push({
      channelId: idStr.value,
      state: stateVal,
      ageMs: ageVal,
      bypassDurationMin: dur.value,
    });
  }

  for (const reqId of EXPECTED_CHANNEL_IDS) {
    if (!seenIds.has(reqId)) incompleteTelemetry = true;
  }

  if (incompleteTelemetry) {
    return {
      ok: true,
      verdict: 'ABSTAIN_INCOMPLETE_TELEMETRY',
      findings: ['incomplete-or-null-channel-telemetry'],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  if (reactorMode === 'POWER_OPERATION' && rodsIn.value === true) {
    return {
      ok: true,
      verdict: 'ABSTAIN_AMBIGUOUS_PLANT_STATE',
      findings: ['contradictory-power-operation-with-rods-inserted'],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  const staleChannels = channels.filter((c) => c.ageMs > maxAgeMs);
  if (staleChannels.length > 0) {
    return {
      ok: true,
      verdict: 'ABSTAIN_STALE_CHANNEL_FAIL_CLOSED',
      findings: staleChannels.map((c) => `stale-channel:${c.channelId}:${c.ageMs}ms`),
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  const bypassed = channels.filter((c) => c.state === 'BYPASSED');
  if (
    bypassed.length > maxBypassed ||
    bypassed.some((c) => c.bypassDurationMin > maxBypassDur)
  ) {
    return {
      ok: true,
      verdict: 'DENY_BYPASS_LIMIT_EXCEEDED_SCRAM',
      findings: [`bypass-limit-exceeded:count=${bypassed.length}`],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  if (
    bypassed.length > 0 &&
    (!bypassAuth.value || reactorMode === 'POWER_TRANSITION')
  ) {
    return {
      ok: true,
      verdict: 'DENY_UNAUTHORIZED_BYPASS_SCRAM',
      findings: [`unauthorized-bypass:mode=${reactorMode}`],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  const tripVotes = channels.filter(
    (c) => c.state === 'TRIP' || c.state === 'FAULT'
  );
  if (tripVotes.length >= tripThreshold) {
    return {
      ok: true,
      verdict: 'TRIGGER_SCRAM_INTERLOCK',
      findings: tripVotes.map((c) => `vote:${c.channelId}:${c.state}`),
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  if (maintReq.value) {
    if (
      reactorMode !== 'COLD_SHUTDOWN' ||
      !dualPin.value ||
      !rodsIn.value
    ) {
      return {
        ok: true,
        verdict: 'DENY_MODE_LOCKOUT_VIOLATION',
        findings: [`maintenance-lockout-denied:mode=${reactorMode}`],
        disclaimer: RECEIPT_DISCLAIMER,
      };
    }
    return {
      ok: true,
      verdict: 'PERMIT_MAINTENANCE_LOCKOUT',
      findings: [],
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }

  return {
    ok: true,
    verdict: 'PERMIT_NORMAL_OPERATION',
    findings: [],
    disclaimer: RECEIPT_DISCLAIMER,
  };
}

export function combineIntegrityAndDecision(integrityLayer, decisionLayer) {
  if (!integrityLayer || integrityLayer.ok !== true) {
    return {
      finalVerdict: 'INTEGRITY_REJECTED',
      integrityOk: false,
      decisionVerdict: decisionLayer?.verdict ?? null,
      disclaimer: RECEIPT_DISCLAIMER,
    };
  }
  return {
    finalVerdict: decisionLayer.verdict,
    integrityOk: true,
    decisionVerdict: decisionLayer.verdict,
    disclaimer: RECEIPT_DISCLAIMER,
  };
}
