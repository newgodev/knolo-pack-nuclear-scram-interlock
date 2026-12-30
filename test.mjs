// Offline test suite covering Layer 1 verify/cite & tamper fail-closed,
// Layer 2 synthetic domain cases, independent exhaustive specification oracle,
// receipt-vs-claim separation, and adversarial untrusted inputs (Node 20+ &
// frozen Object.prototype safe).
// Apache-2.0.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  ROOT_DIR,
  cliReceiptCite,
  cliReceiptVerify,
  verifyReceiptIntegrityLayer,
} from './src/knolo-harness.mjs';
import {
  RECEIPT_DISCLAIMER,
  REQUIRED_RULE_IDS,
  assemblePolicyFromChunks,
} from './src/rules.mjs';
import { combineIntegrityAndDecision, evaluateNuclearCase } from './src/checker.mjs';
import { runExhaustiveOracle } from './src/oracle.mjs';

const pins = JSON.parse(await readFile(path.join(ROOT_DIR, 'proof', 'pins.json'), 'utf8'));
const packPath = path.join(ROOT_DIR, pins.pack);
const fullReceiptPath = path.join(ROOT_DIR, 'proof', 'full-policy.receipt.json');
const partialReceiptPath = path.join(ROOT_DIR, 'proof', 'partial-policy.receipt.json');

async function loadAssembledPolicy() {
  const integrity = await verifyReceiptIntegrityLayer({
    bundlePath: fullReceiptPath,
    packPath,
    expectedSha256: pins.sha256,
    expectedStateRoot: pins.stateRoot,
  });
  assert.equal(integrity.ok, true);
  const assembled = assemblePolicyFromChunks(integrity.citedChunkTexts);
  assert.equal(assembled.complete, true);
  assert.deepEqual(assembled.retrievedRuleIds, REQUIRED_RULE_IDS);
  return { integrity, assembled };
}

test('Layer 1: committed full and partial receipts pass knolo receipt verify and cite with distinct receiptIds', async () => {
  const verFull = await cliReceiptVerify(fullReceiptPath, packPath);
  assert.equal(verFull.ok, true);
  assert.equal(verFull.json.ok, true);
  assert.equal(verFull.json.byteSha256, pins.sha256);
  assert.equal(verFull.json.stateRoot, pins.stateRoot);
  assert.equal(verFull.json.redactedCaller, true);

  const verPart = await cliReceiptVerify(partialReceiptPath, packPath);
  assert.equal(verPart.ok, true);
  assert.equal(verPart.json.ok, true);
  assert.notEqual(verFull.json.receiptId, verPart.json.receiptId);

  const cite = await cliReceiptCite(fullReceiptPath, packPath);
  assert.equal(cite.ok, true);
  assert.equal(cite.json.version, 'knolo-verified-answer-v1');
  assert.equal(cite.json.pack.byteSha256, pins.sha256);
  assert.equal(cite.json.pack.stateRoot, pins.stateRoot);
});

test('Layer 2: all 7 synthetic cases match expected verdicts', async () => {
  const { integrity, assembled } = await loadAssembledPolicy();
  const files = (await readdir(path.join(ROOT_DIR, 'cases')))
    .filter((f) => f.endsWith('.json'))
    .sort();
  assert.equal(files.length, 7);
  for (const file of files) {
    const c = JSON.parse(await readFile(path.join(ROOT_DIR, 'cases', file), 'utf8'));
    const decision = evaluateNuclearCase(assembled, c);
    assert.equal(decision.ok, true, `${file}: expected ok=true`);
    assert.equal(decision.disclaimer, RECEIPT_DISCLAIMER);
    assert.equal(
      combineIntegrityAndDecision(integrity, decision).finalVerdict,
      c.expectedVerdict,
      `${file}: verdict mismatch`
    );
  }
});

test('Independent oracle cross-check: 3240 states achieve 0 mismatches', async () => {
  const { assembled } = await loadAssembledPolicy();
  const report = runExhaustiveOracle(assembled, evaluateNuclearCase);
  assert.equal(report.statesChecked, 3240);
  assert.equal(report.mismatches, 0);
});

test('Receipt vs claim boundary: valid partial receipt (limit=2) yields ABSTAIN_INCOMPLETE_POLICY', async () => {
  const partialIntegrity = await verifyReceiptIntegrityLayer({
    bundlePath: partialReceiptPath,
    packPath,
    expectedSha256: pins.sha256,
    expectedStateRoot: pins.stateRoot,
  });
  assert.equal(partialIntegrity.ok, true);
  const partialAssembled = assemblePolicyFromChunks(partialIntegrity.citedChunkTexts);
  assert.equal(partialAssembled.complete, false);
  const clean = JSON.parse(await readFile(path.join(ROOT_DIR, 'cases', 'permit-normal-single-bypass.json'), 'utf8'));
  assert.equal(
    combineIntegrityAndDecision(partialIntegrity, evaluateNuclearCase(partialAssembled, clean)).finalVerdict,
    'ABSTAIN_INCOMPLETE_POLICY'
  );
});

test('Fail-closed tamper checks: tampered receipt digest, tampered .knolo pack, and wrong pin all fail closed', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'knolo-pack-tamper-'));
  try {
    const bundle = JSON.parse(await readFile(fullReceiptPath, 'utf8'));
    bundle.receipt.recordDigest = `sha256-${'6'.repeat(64)}`;
    const badPath = path.join(tmp, 'bad.receipt.json');
    await writeFile(badPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
    const r1 = await verifyReceiptIntegrityLayer({
      bundlePath: badPath,
      packPath,
      expectedSha256: pins.sha256,
      expectedStateRoot: pins.stateRoot,
    });
    assert.equal(r1.ok, false);
    assert.equal(
      combineIntegrityAndDecision(r1, { ok: true, verdict: 'PERMIT_NORMAL_OPERATION' }).finalVerdict,
      'INTEGRITY_REJECTED'
    );

    const badPack = Buffer.from(await readFile(packPath));
    badPack[badPack.length - 1] ^= 0xbb;
    const badPackPath = path.join(tmp, 'bad.knolo');
    await writeFile(badPackPath, badPack);
    assert.equal((await cliReceiptVerify(fullReceiptPath, badPackPath)).ok, false);

    const wrongPin = await verifyReceiptIntegrityLayer({
      bundlePath: fullReceiptPath,
      packPath,
      expectedSha256: 'f'.repeat(64),
      expectedStateRoot: pins.stateRoot,
    });
    assert.equal(wrongPin.ok, false);
    assert.equal(
      combineIntegrityAndDecision(wrongPin, { ok: true, verdict: 'PERMIT_NORMAL_OPERATION' }).finalVerdict,
      'INTEGRITY_REJECTED'
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('Adversarial untrusted inputs: revoked Proxy, DOMException (null & Object.prototype), WeakRef, FinalizationRegistry, URL, rejected Promise, -0, NaN, __proto__', async () => {
  let unhandled = 0;
  const onUnhandled = () => {
    unhandled += 1;
  };
  process.on('unhandledRejection', onUnhandled);
  try {
    const { assembled } = await loadAssembledPolicy();
    const base = JSON.parse(await readFile(path.join(ROOT_DIR, 'cases', 'permit-normal-single-bypass.json'), 'utf8'));

    const rev = Proxy.revocable({}, {});
    rev.revoke();
    const rejected = Promise.reject(new Error('probe'));
    rejected.catch(() => {});

    const exotics = [
      rev.proxy,
      Object.setPrototypeOf(new WeakRef({}), Object.prototype),
      Object.setPrototypeOf(new FinalizationRegistry(() => {}), null),
      Object.setPrototypeOf(new URL('https://example.com'), null),
      Object.setPrototypeOf(new URLSearchParams('a=1'), Object.prototype),
      Object.setPrototypeOf(new DOMException('d'), null),
      Object.setPrototypeOf(new DOMException('d'), Object.prototype),
      Object.setPrototypeOf(rejected, null),
      Object.defineProperty({ ...base }, Symbol.toStringTag, { value: 'Object' }),
    ];
    for (const ex of exotics) {
      assert.equal(evaluateNuclearCase(assembled, ex).verdict, 'INVALID_INPUT_REJECTED');
    }

    const trap = { ...base };
    Object.defineProperty(trap, 'reactorMode', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    assert.equal(evaluateNuclearCase(assembled, trap).verdict, 'INVALID_INPUT_REJECTED');

    const throwingLen = new Proxy([], {
      get(t, p, r) {
        if (p === 'length') throw new Error('boom-len');
        return Reflect.get(t, p, r);
      },
    });
    assert.equal(
      evaluateNuclearCase(assembled, { ...base, channels: throwingLen }).verdict,
      'INVALID_INPUT_REJECTED'
    );

    const sparse = [];
    sparse[10_000_000] = base.channels[0];
    assert.equal(
      evaluateNuclearCase(assembled, { ...base, channels: sparse }).verdict,
      'INVALID_INPUT_REJECTED'
    );
    assert.equal(
      evaluateNuclearCase(assembled, { ...base, channels: new Array(4) }).verdict,
      'INVALID_INPUT_REJECTED'
    );

    const negZeroAge = JSON.parse(JSON.stringify(base));
    negZeroAge.channels[0].ageMs = -0;
    assert.equal(evaluateNuclearCase(assembled, negZeroAge).verdict, 'INVALID_INPUT_REJECTED');

    const nanDur = JSON.parse(JSON.stringify(base));
    nanDur.channels[1].bypassDurationMin = Number.NaN;
    assert.equal(evaluateNuclearCase(assembled, nanDur).verdict, 'INVALID_INPUT_REJECTED');

    const polluted = JSON.parse('{"caseId":"p","__proto__":{"polluted":1}}');
    assert.equal(evaluateNuclearCase(assembled, polluted).verdict, 'INVALID_INPUT_REJECTED');
    assert.equal(({}).polluted, undefined);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(unhandled, 0);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});
