import assert from 'node:assert/strict';
import test from 'node:test';
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js';
import { runNative } from './native.js';
import { BOARD, CAREERS_ROOT, HOME, PORTAL } from './parser.js';

function board(indiaCount = 0) {
  return `<form class="job-search-results-form" action="${BOARD}">
    <input name="query" value="">
    <select name="country_codes[]"><option value="">Countries</option><option value="IN">India (${indiaCount})</option>
    <option value="US">United States (0)</option></select>
    <select name="department_uids[]"><option value="engineering">Engineering (0)</option></select>
    <div class="job-search-results-content">No results found</div>
    <div class="bottom-pagination"><div class="table-counts">No results found</div></div></form>`;
}

function replay(closingCount = 0) {
  const calls = [];
  const transport = async (url, request) => {
    calls.push([url, request.fresh === true]);
    let html;
    if (url === HOME) html = `<a href="${CAREERS_ROOT}">Careers</a>`;
    else if (url === PORTAL) html = `<a href="${BOARD}">Search for jobs</a>`;
    else {
      assert.equal(url, BOARD);
      html = board(request.fresh ? closingCount : 0);
    }
    return { url, status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from(html), bodyComplete: true };
  };
  return { transport, calls };
}

test('Coursera verifies empty only after two native result and facet reads', async () => {
  const fixture = replay(), jobs = await runNative(fixture);
  assert.deepEqual(fixture.calls, [[HOME, false], [PORTAL, false], [BOARD, false], [BOARD, true]]);
  assert.deepEqual(jobs, []);
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty');
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false);
  assert.equal(jobs[Symbol.for('jobverify.native-html-evidence')].verifiedZeroInventory, true);
});

test('Coursera rejects a no-results label that conflicts with the closing India facet', async () => {
  await assert.rejects(runNative(replay(1)), error => error.code === 'NATIVE_HTML_INCOMPLETE'
    && error.nativeEvidence.failures.some(failure => failure.stage === 'closing-inventory'));
});
