import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { getScraperCatalog, createCatalogScraper } from '../../../scraper-support/providers/index.js'

// A genuine single current cohort. Tests may explicitly mutate only the held
// description; no callback or fixture is passed to the production source.
export const fixture = JSON.parse(gunzipSync(await readFile(new URL('./current-cohort-20261222.json.gz', import.meta.url))))
assert.equal(fixture.kind, 'genuine-current-registered-cohort-20261222')
assert.equal(fixture.packets.length, 15)
assert.equal(fixture.originalHeldJobId, '934')
assert.equal(fixture.fixedRecordedTime, Date.parse(fixture.recordedInventoryVerifiedAt))
assert(fixture.originalSourceClocks.some(clock => clock.value === fixture.fixedRecordedTime))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
for (const packet of fixture.packets) {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bodyBytes); assert.equal(sha(bytes), packet.bodySHA256)
  assert.equal(packet.status, 200); assert.equal(packet.responseUrl, packet.request.url)
}
export const heldDescription = JSON.parse(Buffer.from(fixture.packets[9].bodyBase64, 'base64')).data.job_details.job_description
const normalized = (input, init) => ({ url: String(input), method: init.method ?? 'GET',
  redirect: init.redirect ?? null, credentials: init.credentials ?? null,
  headers: Object.fromEntries(new Headers(init.headers)), bodyPresent: init.body != null,
  body: init.body ?? null, signalPresent: init.signal instanceof AbortSignal })

export async function invokeRecordedFactspan({ changeHeldDescription, assess } = {}) {
  const originalFetch = globalThis.fetch, RealDate = Date, calls = [], clocks = []
  const providers = getScraperCatalog().filter(provider => provider.source === 'factspan')
  assert.equal(providers.length, 1)
  const provider = providers[0]
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.companyCareerPage, fixture.packets[0].request.url)
  const sourceSite = site => /[\\/](?:scraper|scraper-support|scripts|src)[\\/]/.test(site)
  const fixed = (kind, site) => {
    clocks.push({ kind, site, value: fixture.fixedRecordedTime })
    assert(clocks.length <= 100, 'Finite fixed source-clock trace')
    return fixture.fixedRecordedTime
  }
  globalThis.fetch = async (input, init = {}) => {
    const request = normalized(input, init), index = calls.length, packet = fixture.packets[index]
    calls.push(request)
    assert(packet, 'No read beyond the sealed closing census')
    assert.deepEqual(request, packet.request, 'Exact actual registered request sequence')
    init.signal.throwIfAborted()
    let body = Buffer.from(packet.bodyBase64, 'base64')
    if (index === 9 && changeHeldDescription) {
      const parsed = JSON.parse(body)
      assert.equal(parsed.data.job_details.id, 934)
      parsed.data.job_details.job_description = changeHeldDescription(parsed.data.job_details.job_description)
      body = Buffer.from(JSON.stringify(parsed))
    }
    const response = new Response(body, { status: packet.status, headers: { 'content-type': packet.contentType } })
    Object.defineProperties(response, { url: { value: packet.responseUrl }, redirected: { value: false } })
    return response
  }
  globalThis.Date = new Proxy(RealDate, {
    construct(target, args, receiver) {
      const site = new Error().stack.split('\n')[2]?.trim() ?? ''
      return Reflect.construct(target, args.length || !sourceSite(site) ? args : [fixed('date-construct', site)], receiver)
    },
    get(target, name, receiver) {
      return name === 'now' ? () => {
        const site = new Error().stack.split('\n')[2]?.trim() ?? ''
        return sourceSite(site) ? fixed('date-now', site) : RealDate.now()
      } : Reflect.get(target, name, receiver)
    },
  })
  try {
    const jobs = await createCatalogScraper(provider).run({ signal: AbortSignal.timeout(10000) })
    assert.equal(calls.length, fixture.packets.length)
    const assessment = assess ? assess(provider, jobs) : null
    return { provider, jobs, assessment, calls, clocks, fixedRecordedTime: fixture.fixedRecordedTime,
      clockDisclosure: 'All native zero-argument Date readings use the captured inventory verification clock; this corrected assessment is not the preserved original exact chronological replay.' }
  } finally { globalThis.fetch = originalFetch; globalThis.Date = RealDate }
}
