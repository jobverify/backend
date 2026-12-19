import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {run as runWestside} from '../westside/script.js'
import {trentDigest} from './currentNative20261207.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCatalogScraper, getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-v02-20261207.json.gz', import.meta.url))))
const packets = new Map(fixture.packets.map(packet => [packet.method + ' ' + packet.requestedUrl, packet]))
const profile = JSON.parse(fs.readFileSync(new URL('./currentProfile20261207.json', import.meta.url)))
const engineer = 'https://careers.trentlimited.com/job/Mumbai-Data-Engineer-Maha/55823244/'
const expectedSequence = [...profile.corporatePages.filter(page => page.url !== 'https://www.westside.com/').map(page => page.url), profile.board,
  profile.search, ...profile.rows.map(row => row.url)]

test('Trent does not depend on the Westside retail transport', async () => {
  const current = reader({transform: packet => packet.url === 'https://www.westside.com/'
    ? {...packet, status: 503} : packet})
  const jobs = await current.run()
  assert.equal(jobs.length, 3)
  assert.ok(current.attempts.every(attempt => attempt.url !== 'https://www.westside.com/'))
})

test('Westside accepts paired report-only nonce rotation across closing', async () => {
  const current = reader({runner: runWestside, transform: (packet, occurrence) => {
    if (packet.url !== 'https://www.westside.com/') return packet
    const name = 'content-security-policy-report-only', policy = packet.criticalHeaders[name]
    const nonce = /'nonce-([a-f\d]{32})'/.exec(policy)?.[1]
    assert.ok(nonce)
    const replacement = occurrence === 1 ? '33333333333333333333333333333333' : '44444444444444444444444444444444'
    const html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    return {...packet, criticalHeaders: {...packet.criticalHeaders, [name]: policy.replace(nonce, replacement)},
      bodyBase64: Buffer.from(html.replaceAll(nonce, replacement)).toString('base64')}
  }})
  const jobs = await current.run()
  assert.equal(jobs.length, 0)
  assert.equal(current.attempts.length, 24)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Westside rejects an unpaired report-only nonce', async () => {
  const current = reader({runner: runWestside, transform: packet => {
    if (packet.url !== 'https://www.westside.com/') return packet
    const name = 'content-security-policy-report-only', policy = packet.criticalHeaders[name]
    return {...packet, criticalHeaders: {...packet.criticalHeaders,
      [name]: policy.replace(/'nonce-[a-f\d]{32}'/, "'nonce-55555555555555555555555555555555'")}}
  }})
  await assert.rejects(current.run(), /retail report-only nonce\/HTML binding changed/)
  assert.equal(current.attempts.length, 1)
})

test('Westside rejects changes to the remaining report-only policy', async () => {
  const current = reader({runner: runWestside, transform: packet => packet.url === 'https://www.westside.com/'
    ? {...packet, criticalHeaders: {...packet.criticalHeaders,
      'content-security-policy-report-only': packet.criticalHeaders['content-security-policy-report-only'] + "; img-src 'none'"}} : packet})
  await assert.rejects(current.run(), /current corporate recruitment authority changed/)
})

// Unit checks reuse complete genuine entity bytes. Independent physical
// opening/closing reads remain a separate live-validation requirement.
function reader({runner = run, transform, options = {}, packetSource = packets} = {}) {
  const attempts = [], occurrences = new Map()
  const fetchImpl = async (url, init = {}) => {
    const href = new URL(String(url)).href, method = init.method ?? 'GET'
    attempts.push({url: href, method, body: init.body ?? null})
    assert.equal(method, 'GET')
    assert.equal(init.body ?? null, null)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    assert.ok(!href.includes('/talentcommunity/'))
    let packet = packetSource.get(method + ' ' + href)
    assert.ok(packet, 'Only supplied complete public packets or explicit unit controls: ' + href)
    occurrences.set(href, (occurrences.get(href) ?? 0) + 1)
    packet = transform?.(structuredClone(packet), occurrences.get(href)) ?? packet
    const headers = Object.fromEntries(Object.entries(packet.criticalHeaders).filter(([, value]) => value !== null))
    return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64, 'base64'), {status: packet.status, headers}),
      'url', {value: packet.url})
  }
  return {attempts, async run() {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async url => {throw Error('Uninjected publisher request forbidden: ' + String(url))}
    try {
      return await runner({fetchImpl, requestIntervalMs: 0, signal: AbortSignal.timeout(30000), ...options})
    } finally {
      globalThis.fetch = originalFetch
    }
  }}
}

function editBody(packet, needle, replacement) {
  const html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
  assert.equal(html.split(needle).length, 2, 'Negative control changes one genuine carrier')
  return {...packet, bodyBase64: Buffer.from(html.replace(needle, replacement)).toString('base64')}
}

test('Trent returns the three current India roles with complete native criteria', async () => {
  const attempts = []
  const fetchImpl = async (url, init = {}) => {
    const key = (init.method ?? 'GET') + ' ' + new URL(String(url)).href
    attempts.push(key)
    const packet = packets.get(key)
    if (!packet) console.log(JSON.stringify({missingFixtureKey: key}))
    assert.ok(packet, 'Only genuine captured public responses: ' + key)
    assert.equal(init.body ?? null, packet.body)
    const headers = Object.fromEntries(Object.entries(packet.criticalHeaders).filter(([, value]) => value !== null))
    return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64, 'base64'), {status: packet.status, headers}),
      'url', {value: packet.url})
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = async url => {throw Error('Uninjected publisher request forbidden: ' + String(url))}
  let jobs
  try {
    jobs = await run({fetchImpl, requestIntervalMs: 0, signal: AbortSignal.timeout(30000)})
  } finally {
    globalThis.fetch = originalFetch
  }
  assert.equal(jobs.length, 3, 'The current public portal exposes three substantive India roles')
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55823244', '55869944'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDescription.length > 1000))
  assert.ok(attempts.includes('GET https://careers.trentlimited.com/search/'))
})

test('Trent preserves complete native criteria, original role HTML and all closing reads', async () => {
  const current = reader(), jobs = await current.run()
  assert.deepEqual(current.attempts.map(attempt => attempt.url), [...expectedSequence, ...expectedSequence])
  for (const job of jobs) {
    const contract = profile.positiveTrentRoles.find(role => role.id === job.jobId)
    assert.equal(trentDigest(job.sourceDescription), contract.criteriaSHA256)
    assert.equal(job.nativeSourceRecord.completeCriteria, job.sourceDescription)
    assert.deepEqual(job.nativeSourceRecord.posting.nativeMicrodataIssues, [])
    assert.equal(job.nativeSourceRecord.originalRoleHTML,
      Buffer.from(packets.get('GET ' + job.sourceUrl).bodyBase64, 'base64').toString('utf8'))
    assert.equal(job.nativeLegalEmployer, null)
    assert.equal(job.requisitionId, null)
    assert.equal(job.applicationVisited, false)
    assert.equal(job.applicationQualified, false)
    assert.equal(job.sourceScopeComplete, false)
    assert.equal(job.lifecycleCleanupAllowed, false)
  }
})

test('Trent retains all seven native records and four required holds without company totals', async () => {
  const jobs = await reader().run(), audit = jobs.sourceAudit
  assert.equal(audit.completeNativeRows.length, 7)
  assert.equal(audit.completeRoleModels.length, 7)
  assert.equal(audit.physicalPageReceipts.length, 22)
  assert.equal(audit.openingClosingReconciled, true)
  assert.deepEqual(audit.heldRows.map(row => row.id).sort(), ['43557244', '43557344', '57415244', '60354044'])
  assert.deepEqual(readSourceObservationEvidence(jobs, 'trent'), {source: 'trent', recordKind: 'mixed',
    observedRecordCount: 7, observedVacancyCount: 3, sourceScopeComplete: false,
    companyGlobalTotal: null, companyIndiaTotal: null})
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.nativeIndiaTotal, null)
  assert.equal(audit.applicationRequests, false)
  assert.equal(audit.externalProgramsExecuted, false)
})

test('Westside preserves parent observations without substituting Common roles or claiming zero', async () => {
  const jobs = await reader({runner: runWestside}).run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.sourceAudit.heldRows.length, 7)
  assert.equal(jobs.sourceAudit.heldRows.filter(row => row.division === 'Common').length, 5)
  assert.ok(jobs.sourceAudit.heldRows.every(row => /does-not-establish-Westside|other-division/.test(row.reason)))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readSourceObservationEvidence(jobs, 'westside').observedRecordCount, 7)
  assert.equal(readSourceObservationEvidence(jobs, 'westside').observedVacancyCount, 0)
})

for (const source of ['trent', 'westside']) {
  test('registered ' + source + ' preserves the current source contract', async () => {
    const entry = getScraperCatalog().find(row => row.source === source)
    assert.equal(entry.authoritativeCurrentPublication, true)
    assert.equal(entry.sourceScopeComplete, false)
    assert.equal(entry.lifecycleCleanupAllowed, false)
    assert.equal(entry.verifiedPublicJobCount, null)
    const jobs = await reader({runner: options => createCatalogScraper(entry).run(options)}).run()
    const audit = jobs.nativeCollectionEvidence
    assert.equal(jobs.length, source === 'trent' ? 3 : 0)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(audit.source, source)
    assert.equal(audit.completeRoleModels.length, 7)
    assert.equal(audit.heldRows.length, source === 'trent' ? 4 : 7)
    assert.equal(audit.completeNativeRows.length, 7)
    assert.equal(audit.openingClosingReconciled, true)
    assert.equal(audit.physicalPageReceipts.length, source === 'trent' ? 22 : 24)
    assert.equal(readSourceObservationEvidence(jobs, source).observedRecordCount, 7)
  })
  test('registered ' + source + ' cannot replace native rejection with generic recovery', async () => {
    const entry = getScraperCatalog().find(row => row.source === source)
    const current = reader({runner: options => createCatalogScraper(entry).run(options), transform: packet =>
      packet.url === profile.board ? editBody(packet, 'ssoCompanyId', 'unreviewedCompanyId') : packet})
    await assert.rejects(current.run(), /native account or anonymous state changed/)
    assert.equal(current.attempts.length, source === 'trent' ? 3 : 4)
  })
}

for (const [name, needle, replacement] of [
  ['country carrier', 'itemprop="addressCountry"', 'itemprop="unqualifiedCountry"'],
  ['employer carrier', 'itemprop="hiringOrganization"', 'itemprop="unqualifiedOrganization"'],
]) {
  test('rejects changed ' + name + ' in its own native role', async () => {
    const current = reader({transform: packet => packet.url === engineer ? editBody(packet, needle, replacement) : packet})
    const jobs = await current.run()
    assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55869944'])
    assert.ok(jobs.sourceAudit.heldRows.some(row => row.id === '55823244' && /country|employer/.test(row.reason)))
  })
}

test('fresh closing criterion drift holds that role and preserves unrelated jobs', async () => {
  const current = reader({transform: (packet, occurrence) => packet.url === engineer && occurrence === 2
    ? editBody(packet, 'Azure Synapse', 'Azure Changed') : packet})
  const jobs = await current.run()
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55869944'])
  assert.ok(jobs.sourceAudit.heldRows.some(row => row.id === '55823244' && row.reason === 'native-role-changed-during-observation'))
  assert.equal(current.attempts.filter(attempt => attempt.url === engineer).length, 2)
})

test('new native inline program is rejected and never executed', async () => {
  assert.equal(globalThis.__trentNativeExecuted, undefined)
  const current = reader({transform: packet => packet.url === engineer
    ? editBody(packet, '</head>', '<script>globalThis.__trentNativeExecuted = true;</script></head>') : packet})
  await assert.rejects(current.run(), /native publication program or header context changed/)
  assert.equal(globalThis.__trentNativeExecuted, undefined)
})

test('corporate hiring restriction drift is rejected', async () => {
  const current = reader({transform: packet => packet.url === profile.corporatePages[2].url
    ? editBody(packet, '</body>', '<p>All employment is now outside India.</p></body>') : packet})
  await assert.rejects(current.run(), /current corporate recruitment authority changed/)
})

test('hidden corporate hiring restriction also requires review', async () => {
  const current = reader({transform: packet => packet.url === profile.corporatePages[2].url
    ? editBody(packet, '</body>', '<p hidden>All employment is now outside India.</p></body>') : packet})
  await assert.rejects(current.run(), /current corporate recruitment authority changed/)
})

test('foreign corporate canonical is rejected before native acquisition', async () => {
  const current = reader({runner: runWestside, transform: packet => packet.url === profile.corporatePages[0].url
    ? editBody(packet, 'rel="canonical" href="https://westside.com/"', 'rel="canonical" href="https://example.invalid/"') : packet})
  await assert.rejects(current.run(), /corporate canonical owner changed/)
  assert.equal(current.attempts.length, 1)
})

test('native MIME drift is rejected', async () => {
  const current = reader({transform: packet => packet.url === profile.board
    ? {...packet, criticalHeaders: {...packet.criticalHeaders, 'content-type': 'application/json'}} : packet})
  await assert.rejects(current.run(), /native document MIME changed/)
})

test('native critical CSP drift is rejected', async () => {
  const current = reader({transform: packet => packet.url === profile.board
    ? {...packet, criticalHeaders: {...packet.criticalHeaders, 'content-security-policy': "default-src 'none'"}} : packet})
  await assert.rejects(current.run(), /native publication program or header context changed/)
})

test('HTTP 403 stops immediately without retry or closing', async () => {
  const current = reader({transform: packet => ({...packet, status: 403})})
  await assert.rejects(current.run(), /HTTP 403/)
  assert.equal(current.attempts.length, 1)
})

test('caller job limit retains all closing checks and coverage holds', async () => {
  const current = reader({options: {maxJobs: 1}}), jobs = await current.run()
  assert.equal(jobs.length, 1)
  assert.equal(current.attempts.length, 22)
  assert.equal(jobs.sourceAudit.heldRows.filter(row => row.reason === 'caller-job-limit').length, 2)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('expiry uses the observation clock and never establishes company zero', async () => {
  const jobs = await reader({options: {now: () => '2028-01-01T00:00:00.000Z'}}).run()
  assert.equal(jobs.length, 0)
  assert.equal(jobs.sourceAudit.heldRows.filter(row => row.reason === 'native-role-expired').length, 3)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('pre-aborted caller performs no reads', async () => {
  const controller = new AbortController(), reason = Error('caller stopped')
  controller.abort(reason)
  const current = reader({options: {signal: controller.signal}})
  await assert.rejects(current.run(), error => error === reason)
  assert.equal(current.attempts.length, 0)
})

for (const callback of ['onAudit', 'onNativeResponse']) {
  test(callback + ' cannot outlive caller cancellation', async () => {
    const controller = new AbortController(), reason = Error('callback cancelled')
    let called = false
    const current = reader({options: {signal: controller.signal, [callback]: () => {
      called = true
      queueMicrotask(() => controller.abort(reason))
      return new Promise(() => {})
    }}})
    await assert.rejects(current.run(), error => error === reason)
    assert.equal(called, true)
  })
}

test('bound anonymous UUIDs and passive cache IDs can rotate without changing native authority', async () => {
  const current = reader({transform: packet => {
    if (!packet.url.startsWith('https://careers.trentlimited.com/')) return packet
    let html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    const csrf = [...html.matchAll(/("X-CSRF-Token"\s*:\s*")([a-f\d-]{36})(")/g)]
    const tracking = [...html.matchAll(/(\bctid\s*=\s*')([a-f\d-]{36})(')/g)]
    assert.equal(csrf.length, 1)
    assert.equal(tracking.length, 1)
    html = html.replace(csrf[0][2], '11111111-1111-4111-8111-111111111111')
      .replace(tracking[0][2], '22222222-2222-4222-8222-222222222222')
      .replace(/(\/js\/override\.js\?locale=en_(?:US|GB)&amp;i=)\d{1,10}/, '$1123456')
    return {...packet, bodyBase64: Buffer.from(html).toString('base64')}
  }})
  const jobs = await current.run()
  assert.equal(jobs.length, 3)
  assert.equal(current.attempts.length, 22)
})

test('an anonymous value cannot hide an additional authored carrier', async () => {
  const current = reader({transform: packet => {
    if (packet.url !== profile.board) return packet
    const html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    const token = /"X-CSRF-Token"\s*:\s*"([a-f\d-]{36})"/.exec(html)
    assert.ok(token)
    return editBody(packet, '</body>', '<p>' + token[1] + '</p></body>')
  }})
  await assert.rejects(current.run(), /unbound anonymous UUID occurrence/)
})

test('closing inventory row drift cannot produce a partial or company-zero result', async () => {
  const current = reader({transform: (packet, occurrence) => packet.url === profile.search && occurrence === 2
    ? editBody(packet, 'job-tile job-id-60354044', 'changed-tile job-id-60354044') : packet})
  await assert.rejects(current.run(), /native count or pagination is incomplete/)
})

// These mutations are synthetic unit controls built from complete genuine
// packets. They do not represent newly observed publisher jobs or live evidence.
const htmlPacket = (packet, change) => ({...packet,
  bodyBase64: Buffer.from(change(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'))).toString('base64')})
const changeListing = (packet, change) => htmlPacket(packet, html => {
  const tiles = [...html.matchAll(/<li class="job-tile\b[\s\S]*?<\/li>/g)].map(match => match[0])
  assert.equal(tiles.length, 7)
  const changed = change(tiles), block = tiles.join('')
  // Preserve the original whitespace between authored tiles.
  const start = html.indexOf(tiles[0]), end = html.indexOf(tiles.at(-1)) + tiles.at(-1).length
  assert.ok(block.length > 0 && end > start)
  return (html.slice(0, start) + changed.join('\n') + html.slice(end))
    .replaceAll('Showing 1 to 7 of 7 Jobs', `Showing ${changed.length ? 1 : 0} to ${changed.length} of ${changed.length} Jobs`)
    .replace('jobRecordsFound: parseInt("7")', `jobRecordsFound: parseInt("${changed.length}")`)
})

test('stable criteria updates preserve the complete current description', async () => {
  const jobs = await reader({transform: packet => packet.url === engineer
    ? editBody(packet, 'Azure Synapse', 'Azure Changed') : packet}).run()
  assert.equal(jobs.length, 3)
  const role = jobs.find(job => job.jobId === '55823244')
  assert.ok(role.sourceDescription.includes('Azure Changed'))
  assert.equal(role.sourceDescription, role.nativeSourceRecord.completeCriteria)
  assert.ok(!role.sourceDescription.includes('Azure Synapse'))
})

test('unrelated native footer text does not invalidate current criteria', async () => {
  const jobs = await reader({transform: packet => packet.url === engineer
    ? editBody(packet, '</body>', '<footer>Copyright 2027</footer></body>') : packet}).run()
  assert.equal(jobs.length, 3)
})

test('current title and publication date updates are read from their own role', async () => {
  const jobs = await reader({transform: packet => [profile.search, engineer].includes(packet.url)
    ? htmlPacket(packet, html => html.replaceAll('Data Engineer', 'Senior Data Engineer')
      .replace('Sat Nov 28 02:00:00 UTC 2026', 'Sun Nov 29 02:00:00 UTC 2026')) : packet}).run()
  const role = jobs.find(job => job.jobId === '55823244')
  assert.equal(role.title, 'Senior Data Engineer')
  assert.equal(role.postedAt, '2026-11-29T02:00:00.000Z')
})

test('a new published route is discovered without a dated role ID allowlist', async () => {
  const newURL = engineer.replace('55823244', '95823244'), input = new Map(packets)
  const newPacket = htmlPacket(packets.get('GET ' + engineer), html => html.replaceAll('55823244', '95823244'))
  input.set('GET ' + newURL, {...newPacket, requestedUrl: newURL, url: newURL})
  input.set('GET ' + profile.search, changeListing(packets.get('GET ' + profile.search), tiles =>
    [...tiles, tiles.find(tile => tile.includes('job-id-55823244')).replaceAll('55823244', '95823244')]))
  const current = reader({packetSource: input}), jobs = await current.run()
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55823244', '55869944', '95823244'])
  assert.equal(current.attempts.filter(attempt => attempt.url === newURL).length, 2)
  assert.equal(jobs.sourceAudit.completeNativeRows.length, 8)
})

test('explicit India worksite beyond Mumbai is preserved', async () => {
  const jobs = await reader({transform: packet => packet.url === engineer ? htmlPacket(packet, html =>
    html.replaceAll('Mumbai', 'Bengaluru').replaceAll(engineer.replace('Mumbai', 'Bengaluru'), engineer)) : packet}).run()
  const role = jobs.find(job => job.jobId === '55823244')
  assert.equal(role.city, 'Bengaluru')
  assert.equal(role.location, 'Bengaluru, India')
  assert.equal(role.country, 'India')
})

test('responsive listing reorder leaves stable role identities intact', async () => {
  const jobs = await reader({transform: (packet, occurrence) => packet.url === profile.search && occurrence === 2
    ? changeListing(packet, tiles => tiles.toReversed()) : packet}).run()
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55823244', '55869944'])
})

for (const closingOnly of [false, true]) {
  test((closingOnly ? 'closing' : 'stable') + ' role removal preserves the other current roles', async () => {
    const current = reader({transform: (packet, occurrence) => packet.url === profile.search && (!closingOnly || occurrence === 2)
      ? changeListing(packet, tiles => tiles.filter(tile => !tile.includes('job-id-55823244'))) : packet})
    const jobs = await current.run()
    assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55869944'])
    assert.equal(current.attempts.filter(attempt => attempt.url === engineer).length, closingOnly ? 1 : 0)
    if (closingOnly) assert.ok(jobs.sourceAudit.heldRows.some(row => row.id === '55823244'
      && row.reason === 'native-role-removed-during-observation'))
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  })
}

test('an updated expiry holds only the expired role', async () => {
  const jobs = await reader({transform: packet => packet.url === engineer
    ? editBody(packet, 'Fri Oct 01 18:30:00 UTC 2027', 'Tue Dec 01 18:30:00 UTC 2026') : packet}).run()
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55869944'])
  assert.ok(jobs.sourceAudit.heldRows.some(row => row.id === '55823244' && row.reason === 'native-role-expired'))
})

test('explicit Westside division qualifies current roles without borrowing Common rows', async () => {
  const jobs = await reader({runner: runWestside, transform: packet => packet.url === profile.search
    ? htmlPacket(packet, html => html.replaceAll('Common', 'Westside')) : packet}).run()
  assert.deepEqual(jobs.map(job => job.jobId).sort(), ['55814544', '55823244', '55869944'])
  assert.ok(jobs.every(job => job.company === 'Westside' && job.companyDomain === 'westside.com'))
  assert.equal(jobs.sourceAudit.heldRows.length, 4)
  assert.ok(!readInventoryEvidence(jobs).reason.includes('brand-not-established'))
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('a zero caller limit preserves the qualified Westside brand audit', async () => {
  const current = reader({runner: runWestside, options: {maxJobs: 0},
    transform: packet => packet.url === profile.search
      ? htmlPacket(packet, html => html.replaceAll('Common', 'Westside')) : packet})
  const jobs = await current.run()
  assert.equal(jobs.length, 0)
  assert.equal(current.attempts.length, 24)
  assert.equal(jobs.sourceAudit.heldRows.filter(row => row.reason === 'caller-job-limit').length, 3)
  const evidence = readInventoryEvidence(jobs)
  assert.ok(evidence.reason.includes('Westside-division-criteria-extracted'))
  assert.ok(!evidence.reason.includes('brand-not-established'))
  assert.equal(evidence.listingComplete, false)
  assert.equal(jobs.sourceAudit.sourceScopeComplete, false)
  assert.equal(jobs.sourceAudit.lifecycleCleanupAllowed, false)
})

test('a role first seen at closing is retained as an addition hold until a later run', async () => {
  const newURL = engineer.replace('55823244', '95823244'), input = new Map(packets)
  const newPacket = htmlPacket(packets.get('GET ' + engineer), html => html.replaceAll('55823244', '95823244'))
  input.set('GET ' + newURL, {...newPacket, requestedUrl: newURL, url: newURL})
  const jobs = await reader({packetSource: input, transform: (packet, occurrence) => packet.url === profile.search && occurrence === 2
    ? changeListing(packet, tiles => [...tiles, tiles.find(tile => tile.includes('job-id-55823244'))
      .replaceAll('55823244', '95823244')]) : packet}).run()
  assert.equal(jobs.length, 3)
  assert.ok(jobs.sourceAudit.heldRows.some(row => row.id === '95823244' && row.reason === 'native-role-added-during-observation'))
  assert.equal(jobs.sourceAudit.completeClosingRoleModels.length, 8)
  assert.equal(jobs.sourceAudit.completeRoleModels.length, 7)
})

test('ordinary corporate business copy does not change recruitment authority', async () => {
  const jobs = await reader({transform: packet => packet.url === 'https://trentlimited.com/'
    ? editBody(packet, '</body>', '<p>Revenue increased this year. More stores will open in 2027.</p></body>') : packet}).run()
  assert.equal(jobs.length, 3)
  assert.equal(jobs.sourceAudit.openingClosingReconciled, true)
})

test('a corporate wrapper containing Careers does not pin its unrelated direct text', async () => {
  const jobs = await reader({transform: packet => packet.url === 'https://trentlimited.com/'
    ? htmlPacket(packet, html => html.replace(/(<body\b[^>]*>)/, '$1<div>Copyright 2027')
      .replace('</body>', '</div></body>')) : packet}).run()
  assert.equal(jobs.length, 3)
})

test('hidden corporate restriction keeps its complete inline country text', async () => {
  const current = reader({transform: packet => packet.url === profile.corporatePages[2].url
    ? editBody(packet, '</body>', '<p hidden>All employment is now <strong>outside India</strong>.</p></body>') : packet})
  await assert.rejects(current.run(), /current corporate recruitment authority changed/)
})
