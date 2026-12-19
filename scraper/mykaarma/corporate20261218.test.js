import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { corporate, C, B } from './nativeContract20261107.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'

const capture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/deployment-20261218/current-publisher.json.gz', import.meta.url))))
const html = Buffer.from(capture.packets.find(row => row.requestedUrl === C).bodyBase64, 'base64').toString()

test('the current original corporate page binds both public links to its same native board', () => {
  const binding = corporate(html)
  assert.equal(binding.title, 'Careers at myKaarma | Explore Open Roles')
  assert.equal(binding.canonical, C)
  assert.equal(binding.board, B)
  assert.equal(binding.tenant, 'mykaarma')
})

for (const [name, change] of [
  ['another employer', value => value.replaceAll('data-job-board-id="mykaarma"', 'data-job-board-id="another-employer"')],
  ['an unknown alternate feed', value => value.replace('https://mykaarma.com/feed/', 'https://other.example/jobs/feed/')],
  ['a recruiting label on the blog feed', value => value.replace('title="myKaarma &raquo; Feed"', 'title="myKaarma Careers Feed"')],
  ['an executable feed type', value => value.replace('type="application/rss+xml"', 'type="text/javascript"')],
  ['another WordPress document', value => value.replace('wp/v2/pages/1007411', 'wp/v2/pages/9999999')],
  ['another oEmbed origin', value => value.replace('url=https%3A%2F%2Fmykaarma.com%2Fcareers%2F', 'url=https%3A%2F%2Fother.example%2Fcareers%2F')],
  ['another framed resource', value => value.replaceAll('video/1077602858', 'video/9876543210')],
  ['executable framed content', value => value.replace('title="Life at myKaarma"', 'title="Life at myKaarma" srcdoc="another role board"')],
  ['a hidden recruiting frame', value => value.replace('</body>', '<iframe hidden src="https://other.example/jobs"></iframe></body>')],
  ['a CSS-hidden recruiting frame', value => value.replace('</body>', '<iframe style="display:none" srcdoc="careers"></iframe></body>')],
  ['a frame below a hidden parent', value => value.replace('</body>', '<div hidden><iframe src="https://other.example/jobs"></iframe></div></body>')],
  ['inline recruiting navigation', value => value.replace('</body>', '<script>window.location.href="https://other.example/jobs";</script></body>')],
  ['computed inline recruiting navigation', value => value.replace('</body>', '<script>window["loc"+"ation"]["href"]="https://other.example/"+"jobs";</script></body>')],
  ['inline navigation below a hidden parent', value => value.replace('</body>', '<div hidden><script>location.assign("https://other.example/jobs")</script></div></body>')],
  ['an undeclared external program', value => value.replace('</body>', '<script src="https://other.example/navigation.js"></script></body>')],
  ['a changed tag-manager program', value => value.replace('GTM-PHJWKK9K', 'GTM-OTHER')],
  ['a changed inline program type', value => value.replace('type="speculationrules"', 'type="text/javascript"')],
  ['a hidden recruiting object', value => value.replace('</body>', '<div hidden><object data="https://other.example/jobs"></object></div></body>')],
  ['a hidden recruiting embed', value => value.replace('</body>', '<div hidden><embed src="https://other.example/jobs"></div></body>')],
  ['a hidden image error handoff', value => value.replace('</body>', '<img hidden src="broken" onerror="location.href=\'https://other.example/jobs\'"></body>')],
  ['an image error handoff below a hidden parent', value => value.replace('</body>', '<div hidden><img src="broken" onerror="location.href=\'https://other.example/jobs\'"></div></body>')],
  ['a hidden stylesheet error handoff', value => value.replace('</body>', '<link hidden rel="stylesheet" href="broken" onerror="location.href=\'https://other.example/jobs\'"></body>')],
  ['a changed import-map authority', value => value.replace('https://mykaarma.com/wp-includes/js/dist/script-modules/interactivity/index.min.js', 'https://other.example/jobs.js')],
  ['a changed passive context effect', value => value.replace("a.height=1;", "a.height=2;")],
  ['a changed passive context script authority', value => value.replace('/cdn-cgi/challenge-platform/scripts/jsd/main.js', '/other/jobs.js')],
  ['an appended passive context effect', value => value.replace('</body>', '<script>window.__CF$cv$params={r:"0"};location.href="https://other.example/jobs"</script></body>')],
  ['another current native role handoff', value => value.replace('</body>', '<a href="https://another.example/careers">Careers</a></body>')],
  ['a duplicate current board link', value => value.replace('</body>', '<a href="'+B+'">Submit</a></body>')],
  ['an unknown employer title', value => value.replace('<title>Careers at myKaarma | Explore Open Roles</title>', '<title>Careers at another employer</title>')],
]) test('the current publisher still rejects '+name, () => {
  const changed = change(html)
  assert.notEqual(changed, html)
  assert.throws(() => corporate(changed), /handoff|title|tenant|feed/i)
})

test('fresh passive context identifiers retain exactly the reviewed unexecuted program effects', () => {
  const changed = html.replaceAll('a6c075effe712f6d', '0123456789abcdef').replaceAll('MTc5NzYyMDk1Mw==', 'MTc5NzYyMTAwMA==')
  assert.notEqual(changed, html)
  assert.equal(corporate(changed).tenant, 'mykaarma')
})

test('the current publisher reaches the original native access denial and stops without retry', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured network request') })
  const requests = []
  const provider = getScraperCatalog().find(row => row.source === 'mykaarma')
  await assert.rejects(createCatalogScraper(provider).run({ now: capture.capturedAt, requestIntervalMs: 0, fetchImpl: async (input, init) => {
    const url = String(input), packet = capture.packets.find(row => row.requestedUrl === url)
    requests.push(url)
    assert.ok(packet, 'Uncaptured request: '+url)
    assert.equal(init.method, 'GET')
    return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64, 'base64'), { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  } }), error => error.status === 403 && error.abortRetries === true)
  assert.equal(requests.length, 3)
})
