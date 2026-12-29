import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { run } from './script.js'

const HOME = 'https://joinditto.in/'
const CAREERS = 'https://careers.joinditto.in/'
const ABOUT = HOME + 'about-us/'
const CLIENT = CAREERS + 'static/careers/careers.js'
const fixture = JSON.parse(readFileSync(new URL('./test-data/current-authority-20261221.json', import.meta.url)))
const rawHome = readFileSync(new URL('./test-data/current-authority-20261221-home.html', import.meta.url))
const rawListing = readFileSync(new URL('./test-data/current-authority-20261221-listing.html', import.meta.url))
const home = rawHome.toString('utf8')
const listing = rawListing.toString('utf8')
const anchor = '<a class="desktop-link" href="' + ABOUT + '">About Ditto</a>'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

// A transport prefix only. The explicit asset boundary prevents any invented
// client, role or closing response from being accepted as current evidence.
function prefix({ corporate = home, careers = listing } = {}) {
  const calls = []
  const boundary = new Error('Uncaptured literal client boundary; authority prefix only')
  const options = { fetchPage: async url => {
    calls.push(url)
    if (url === HOME) return { status: 200, url, headers: { 'content-type': 'text/html' }, html: corporate }
    if (url === CAREERS) return { status: 200, url, headers: { 'content-type': 'text/html' }, html: careers }
    assert.equal(url, CLIENT, 'Only the next literally declared client may be attempted')
    throw boundary
  } }
  return { calls, boundary, options }
}

const replaceAnchor = (body, replacement) => {
  assert.equal(body.split(anchor).length, 2, 'Exactly one captured About Ditto anchor')
  return body.replace(anchor, replacement)
}
const legacyListing = () => replaceAnchor(listing, anchor.replace(ABOUT, HOME))
async function reachesDeclaredClient(options) {
  const io = prefix(options)
  await assert.rejects(run(io.options), error => error === io.boundary)
  assert.deepEqual(io.calls, [HOME, CAREERS, CLIENT])
}
async function rejectsAuthority(careers, pattern = /reciprocal corporate employer link unavailable/) {
  const io = prefix({ careers })
  await assert.rejects(run(io.options), pattern)
  assert.deepEqual(io.calls, [HOME, CAREERS])
}

test('Ditto authority fixtures retain both complete independently captured original bodies', () => {
  assert.equal(fixture.synthetic, false)
  assert.equal(fixture.packets.length, 2)
  assert.equal(rawHome.length, 422588)
  assert.equal(rawListing.length, 8795)
  assert.equal(digest(rawHome), '9b7b03571b6e8de76f9b5800ffe8d4c88382c50bbcec8f21379695db5b97c3a3')
  assert.equal(digest(rawListing), '6fcf0db232e2a00b4b83d6734a8d7a145df78e99cfae06b0810ed9f45865ecef')
  for (const [index, bytes] of [rawHome, rawListing].entries()) {
    assert.equal(bytes.length, fixture.packets[index].bytes)
    assert.equal(digest(bytes), fixture.packets[index].sha256)
  }
})

test('genuine current corporate handoff and exact About Ditto page link reach the declared asset boundary', async () => {
  await reachesDeclaredClient()
})

test('fixture-derived legacy exact HOME link remains compatible with the same employer authority', async () => {
  await reachesDeclaredClient({ careers: legacyListing() })
})

test('foreign and lookalike About Ditto links do not establish reciprocal corporate authority', async () => {
  for (const url of ['https://other.invalid/about-us/', 'https://joinditto.in.other.invalid/about-us/']) {
    await rejectsAuthority(replaceAnchor(listing, anchor.replace(ABOUT, url)))
  }
})

test('unknown same-origin paths and unreviewed query or fragment variants remain rejected', async () => {
  for (const url of [HOME + 'other/', ABOUT + '?company=other', ABOUT + '#other']) {
    await rejectsAuthority(replaceAnchor(listing, anchor.replace(ABOUT, url)))
  }
})

test('hidden or contradictory duplicate employer links remain unresolved', async () => {
  await rejectsAuthority(replaceAnchor(listing, '<div hidden>' + anchor + '</div>'))
  await rejectsAuthority(replaceAnchor(listing, anchor + anchor.replace(ABOUT, 'https://other.invalid/about-us/')))
})

test('fixture-derived legacy link cannot mask a changed legal employer or license', async () => {
  for (const [from, to] of [
    ['"legalName":"Ditto Insurance Advisory Private Limited"', '"legalName":"Other Employer Private Limited"'],
    ['"value":"CA0738"', '"value":"CA9999"'],
  ]) {
    assert.equal(listing.split(from).length, 2)
    await rejectsAuthority(legacyListing().replace(from, to), /native listing legal employer identity changed/)
  }
})

test('fixture-derived legacy link cannot mask extra executable or unaccounted recruitment authority', async () => {
  await rejectsAuthority(legacyListing().replace('</head>', '<script>globalThis.unreviewed=true</script></head>'), /executable/)
  await rejectsAuthority(legacyListing().replace('</body>', '<a href="https://foreign.invalid/jobs/">Other open roles</a></body>'), /additional recruitment handoff/)
})
