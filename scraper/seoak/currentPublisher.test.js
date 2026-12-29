import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { canRecoverSoftRecruitmentFailure } from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import { CANONICAL_CAREERS_URL, CAREERS_URL, run } from './script.js'

const assetPath = '/_next/static/chunks/role-page.js'
const assetUrl = new URL(assetPath, CANONICAL_CAREERS_URL).href
const publisherRoles = [
  { id: 4, role: 'Account Executive', type: 'Business & Sales', location: 'Work From Office',
    heading: 'Role: Account Associate', overview: 'Manage accounts.', responsibilities: ['Follow up on leads.'], qualifications: [] },
  { id: 7, role: 'Sales Manager', type: 'Business & Sales', location: 'Work From Office',
    heading: 'Role: Sales Manager', overview: 'Manage sales.', responsibilities: ['Monitor and report sales.'],
    qualifications: ['Experience in sales management.'] },
]
const stream = [
  '0:' + JSON.stringify({ __route: 'route:/careers', __srcPage: ['careers', 'page'], 'page:/careers': '$L2' }),
  '2:' + JSON.stringify([['$', 'div', null, { className: 'footer-support-container', children: ['$', '$L3', null, {}] }]]),
  '3:I' + JSON.stringify(['abcd1234', ['$4', '', '$5', ''], 'default', 1]),
  '4:' + JSON.stringify('m' + assetPath + '\n/_next/static/css/page.css'),
  '5:' + JSON.stringify('p' + assetPath),
].join('\n')
const streamScript = `((self[Symbol.for("vinext.navigationRuntime")]??={bootstrap:{},functions:{}}).bootstrap.rsc??={rsc:[]}).rsc.push(${JSON.stringify(stream)})`
const listing = `<html><head><title>Careers | SEOAK</title></head><body>
  <h1 class="cr-hero__title">Discover Career Opportunities at SEOAK!</h1>
  <section class="cr-section"><h2>Open <span>Position</span></h2><div class="cr-roles">
  ${publisherRoles.map(({ role }) => `<button class="cr-role cr-rise" aria-controls="cr-detail">
    <span class="cr-role__name">${role}</span>
    <span class="cr-role__meta"><span>Type: <!-- -->Business &amp; Sales</span><span>Location: <!-- -->Work From Office</span></span>
  </button>`).join('')}
  </div><div id="cr-detail" class="cr-detail"><div class="cr-detail__inner"></div></div></section>
  <button type="button">Apply Now</button>
  <div class="tc-footer">©SEOAK INNOVATIONS PRIVATE LIMITED. All Rights Reserved 2026</div>
  <script>${streamScript}</script></body></html>`
const program = `
  import { b as register } from "./shared.js";
  const roles = ${JSON.stringify(publisherRoles)};
  const Detail = ({role}) => R.jsxs("div", {children: [
    R.jsx("h2", {className: "cr-detail__title", children: role.heading}),
    R.jsx("p", {className: "cr-detail__text", children: role.overview}),
    R.jsx("ul", {className: "cr-list", children: role.responsibilities.map(item => R.jsx("li", {children:item}))}),
    R.jsx("ul", {className: "cr-list", children: role.qualifications.map(item => R.jsx("li", {children:item}))}),
  ]});
  function Careers() {
    const [selected, setSelected] = React.useState(null);
    const selectedRole = roles.find(role => role.id === selected);
    const toggle = id => setSelected(previous => previous === id ? null : id);
    return R.jsxs("section", {children: [
      R.jsx("div", {className:"cr-roles", children: roles.map(role => R.jsxs("button", {
        "aria-controls":"cr-detail", onClick:() => toggle(role.id),
        children:R.jsx("span", {className:"cr-role__name", children:role.role}),
      }))}),
      R.jsx("div", {className:"cr-detail__inner", children:selectedRole ? R.jsx(Detail, {role:selectedRole}) : null}),
    ]});
  }
  register("abcd1234", {get default() { return Careers; }});`

const response = (url, status, body, headers = {}) => {
  const result = new Response(body, { status, headers })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

test('SEOAK follows only its exact public careers redirect and registered role component', async t => {
  const requested = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requested.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (url === CAREERS_URL) return response(url, 301, '', { location: CANONICAL_CAREERS_URL })
    if (url === CANONICAL_CAREERS_URL) return response(url, 200, listing, { 'content-type': 'text/html' })
    if (url === assetUrl) return response(url, 200, program, { 'content-type': 'text/javascript' })
    assert.fail('Unexpected public request ' + url)
  })
  const jobs = await run()
  assert.deepEqual(requested, [CAREERS_URL, CANONICAL_CAREERS_URL, assetUrl])
  assert.deepEqual(jobs.map(job => [job.title, job.country, job.location, job.sourceDetailComplete]), [
    ['Account Executive', null, 'Work From Office', false], ['Sales Manager', null, 'Work From Office', true],
  ])
  assert.equal(jobs[0].sourceDetailNativeTitle, 'Account Associate')
  assert.equal(jobs[0].sourceDetailFailureKind, 'source-detail-title-mismatch')
  assert.equal(jobs[0].sourceDescription, null)
  assert.equal(jobs[1].sourceDetailUrl, assetUrl)
  assert.equal(jobs[1].sourceDescription, 'Role: Sales Manager\nOverview\nManage sales.\nResponsibilities\nMonitor and report sales.\nQualifications\nExperience in sales management.')
  assert(jobs.every(job => job.sourceCountryScopeUnresolved && job.sourceScopeComplete === false
    && job.lifecycleCleanupAllowed === false && job.requisitionId === null && job.applyUrl === null))
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('SEOAK stops at a foreign redirect or actual denial without a second request', async t => {
  for (const [status, headers, denial] of [
    [301, { location: 'https://foreign.example/careers' }, false],
    [429, { 'retry-after': '40', location: CANONICAL_CAREERS_URL }, true],
    [200, { 'cf-mitigated': 'challenge', 'content-type': 'text/html' }, true],
  ]) {
    await t.test('HTTP ' + status, async subtest => {
      const fetch = subtest.mock.method(globalThis, 'fetch', async url => response(url, status, '', headers))
      await assert.rejects(run(), error => error.status === status && (denial
        ? error.failureKind === 'blocked_or_access_denied' && !canRecoverSoftRecruitmentFailure(error)
        : /careers surface/.test(error.message)))
      assert.equal(fetch.mock.callCount(), 1)
      assert.equal(fetch.mock.calls[0].arguments[0], CAREERS_URL)
    })
  }
})

test('SEOAK leaves current details held if the exact active role declaration is absent or ambiguous', async () => {
  for (const html of [
    listing.replace('<script>', '<script type="application/json">'),
    listing.replace('<script>', '<template><script>').replace('</script>', '</script></template>'),
    listing.replace('/_next/static/chunks/role-page.js', '//foreign.example/role-page.js'),
    listing.replace('</body>', `<script>${streamScript}</script></body>`),
    listing.replace('route:/careers', 'route:/training'),
  ]) {
    const jobs = await run({
      fetchText: async () => ({ url: CANONICAL_CAREERS_URL, html }),
      fetchAsset: async () => assert.fail('Unqualified declaration must never be read'),
    })
    assert(jobs.every(job => job.sourceDetailComplete === false && job.sourceDescription === null))
  }
})

test('SEOAK refuses static details once any native role binding changes', async () => {
  for (const module of [
    program.replace('toggle(role.id)', 'toggle(4)'),
    program.replace('role.id === selected', 'role.id === 7'),
    program.replace('{role:selectedRole}', '{role:roles[1]}'),
    program.replace('get default() { return Careers; }', 'get default() { return Detail; }'),
    program.replace('Monitor and report sales.', '').replace('role.qualifications.map', 'role.responsibilities.map'),
  ]) {
    const jobs = await run({
      fetchText: async () => ({ url: CANONICAL_CAREERS_URL, html: listing }),
      fetchAsset: async url => ({ status: 200, url, html: module }),
    })
    assert(jobs.every(job => job.sourceDetailComplete === false && job.sourceDescription === null))
  }
})

test('SEOAK preserves visible cards and stops after a denied role asset', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url === CAREERS_URL) return response(url, 301, '', { location: CANONICAL_CAREERS_URL })
    if (url === CANONICAL_CAREERS_URL) return response(url, 200, listing, { 'content-type': 'text/html' })
    assert.equal(url, assetUrl)
    return response(url, 403, '', { 'cf-mitigated': 'challenge' })
  })
  const jobs = await run()
  assert.equal(fetch.mock.callCount(), 3)
  assert.equal(jobs.length, 2)
  assert(jobs.every(job => job.sourceDetailComplete === false && job.sourceDetailFailureKind === 'source-detail-access-failed'))
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
