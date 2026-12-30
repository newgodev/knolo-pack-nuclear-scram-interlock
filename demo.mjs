// Offline walkthrough demonstrating separated Layer 1 (Knolo receipt integrity)
// and Layer 2 (offline 2-of-4 RPS SCRAM voting, bypass-limit, maintenance-lockout, and stale-channel checker).
// Apache-2.0.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT_DIR, verifyReceiptIntegrityLayer } from './src/knolo-harness.mjs';
import { PACK_SLUG, RECEIPT_DISCLAIMER, assemblePolicyFromChunks } from './src/rules.mjs';
import { combineIntegrityAndDecision, evaluateNuclearCase } from './src/checker.mjs';

const pins = JSON.parse(await readFile(path.join(ROOT_DIR, 'proof', 'pins.json'), 'utf8'));
const packPath = path.join(ROOT_DIR, pins.pack);
const fullIntegrity = await verifyReceiptIntegrityLayer({
  bundlePath: path.join(ROOT_DIR, 'proof', 'full-policy.receipt.json'),
  packPath,
  expectedSha256: pins.sha256,
  expectedStateRoot: pins.stateRoot,
});
const partialIntegrity = await verifyReceiptIntegrityLayer({
  bundlePath: path.join(ROOT_DIR, 'proof', 'partial-policy.receipt.json'),
  packPath,
  expectedSha256: pins.sha256,
  expectedStateRoot: pins.stateRoot,
});

console.log(`=== ${pins.packName} ===`);
console.log(`Disclaimer: ${RECEIPT_DISCLAIMER}`);
console.log(`Pinned SHA-256: ${pins.sha256}`);
console.log(`Pinned stateRoot: ${pins.stateRoot}`);
console.log(
  `Layer 1 (full-policy receipt): ok=${fullIntegrity.ok} receiptId=${fullIntegrity.verify?.receiptId} citedChunks=${fullIntegrity.citedChunkTexts?.length ?? 0}`
);
console.log(
  `Layer 1 (partial-policy receipt): ok=${partialIntegrity.ok} receiptId=${partialIntegrity.verify?.receiptId} citedChunks=${partialIntegrity.citedChunkTexts?.length ?? 0}`
);

const assembled = assemblePolicyFromChunks(fullIntegrity.citedChunkTexts);
const caseFiles = (await readdir(path.join(ROOT_DIR, 'cases')))
  .filter((f) => f.endsWith('.json'))
  .sort();
console.log('Layer 2 (offline deterministic policy decisions):');
for (const f of caseFiles) {
  const c = JSON.parse(await readFile(path.join(ROOT_DIR, 'cases', f), 'utf8'));
  const decision = evaluateNuclearCase(assembled, c);
  const combined = combineIntegrityAndDecision(fullIntegrity, decision);
  console.log(
    `  - ${c.caseId}: verdict=${combined.finalVerdict} (expected=${c.expectedVerdict}, findings=${decision.findings.length})`
  );
}
console.log(`Pack slug: ${PACK_SLUG}`);
