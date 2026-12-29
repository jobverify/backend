import { createHash } from 'node:crypto'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'sonata'
const EMPLOYER = 'https://www.sonata-software.com/careers'
const ORIGIN = 'https://sonataone.darwinbox.in'
const BASE = '/ms/candidatev2/'
export const CURRENT_DARWINBOX_BOARD = `${ORIGIN}${BASE}main/careers/home`
export const CURRENT_DARWINBOX_CLIENT = `${ORIGIN}${BASE}main.2a0dc5d1712b3138.js`
export const CURRENT_DARWINBOX_CONFIG = `${ORIGIN}/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main`

const PROGRAM_SHA256 = '60fc5b0fdb8ba4c79d5741874ea1fc9b7d6a46bc49c809781d81e82ebab6290d'
const ACCESS_STATUSES = new Set([401, 403, 429, 451])
const CHALLENGE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required)|\bcf-chl-opt\b|<h1[^>]*>\s*verify you are human/i
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export function hasCurrentSonataHandoff(html) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const buttons = document.nodes(node => node.tag === 'a'
    && document.text(node).replace(/\u2019/g, "'") === "I'm Engineering the Next")
  return titles.length === 1 && titles[0] === 'Careers — Sonata Software'
    && document.nodes(node => node.tag === 'base').length === 0
    && buttons.length === 1 && buttons[0].attrs.href === CURRENT_DARWINBOX_BOARD
}

function hasCurrentDarwinboxShell(html) {
  const document = readNativeDocument(html)
  const bases = document.nodes(node => node.tag === 'base').map(node => node.attrs.href)
  const scripts = document.nodes(node => node.tag === 'script' && typeof node.attrs.src === 'string'
    && /(?:^|\/)main\.[a-f0-9]+\.js$/.test(node.attrs.src))
  return bases.length === 1 && bases[0] === BASE
    && document.nodes(node => node.tag === 'app-root').length === 1
    && scripts.length === 1 && scripts[0].attrs.src === 'main.2a0dc5d1712b3138.js'
    && scripts[0].attrs.type === 'module' && !Object.hasOwn(scripts[0].attrs, 'nomodule')
}

const accessChallenge = page => page.accessChallenge === true || page.headers?.['cf-mitigated'] === 'challenge'
  || page.headers?.['x-amzn-waf-action'] === 'challenge' || CHALLENGE.test(page.html ?? '')

async function fetchPage(url, { signal, fetchImpl = globalThis.fetch }) {
  const accept = url === CURRENT_DARWINBOX_CONFIG ? 'application/json,text/plain,*/*'
    : url === CURRENT_DARWINBOX_CLIENT ? 'application/javascript,*/*;q=0.8'
      : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
  const response = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
    overflowError: Error('Sonata public employment response exceeds its body budget'),
    fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
      Accept: accept, 'Accept-Language': 'en', 'User-Agent': USER_AGENT,
    } }),
  })
  return { status: response.status, url: response.url, headers: response.headers,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8') }
}

function coverageHold(page, stage, reads, timestamp, publisherVerified) {
  const challenge = accessChallenge(page)
  const denied = ACCESS_STATUSES.has(page.status) || challenge
  const reason = denied ? `sonata-darwinbox-${stage}-${challenge ? 'access-challenge' : 'access-denied'}-http-${page.status}`
    : 'sonata-darwinbox-vacancy-inventory-unverified'
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, stage, publisherVerified, surfaceStatus: page.status, accessChallenge: challenge,
    ...(denied ? { failureKind: 'blocked_or_access_denied' } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: page.url, firstParty: publisherVerified,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: reads, verifiedAt: timestamp, reason })
}

function requireSurface(ok, message) {
  if (!ok) throw firstPartyFailure(SOURCE, message)
}

export async function runCurrentSonata({ readPage = fetchPage, fetchImpl, signal, now = () => new Date().toISOString() } = {}) {
  let reads = 0
  const read = async url => {
    signal?.throwIfAborted()
    reads++
    const page = await readPage(url, { signal, fetchImpl })
    signal?.throwIfAborted()
    requireSurface(page?.url === url, 'The current public employment response changed destination')
    return page
  }
  const held = (page, stage, publisherVerified = true) => coverageHold(page, stage, reads, now(), publisherVerified)
  const stopped = page => ACCESS_STATUSES.has(page.status) || accessChallenge(page)

  const publisher = await read(EMPLOYER)
  if (stopped(publisher)) return held(publisher, 'publisher', false)
  requireSurface(publisher.status === 200 && hasCurrentSonataHandoff(publisher.html), 'The official careers handoff has changed')
  const board = await read(CURRENT_DARWINBOX_BOARD)
  if (stopped(board)) return held(board, 'board')
  requireSurface(board.status === 200 && hasCurrentDarwinboxShell(board.html), 'The current Darwinbox candidate shell has changed')
  const client = await read(CURRENT_DARWINBOX_CLIENT)
  if (stopped(client)) return held(client, 'client')
  requireSurface(client.status === 200 && typeof client.html === 'string'
    && /^(?:text|application)\/javascript(?:;|$)/i.test(client.headers?.['content-type'] ?? '')
    && createHash('sha256').update(client.html).digest('hex') === PROGRAM_SHA256,
  'The reviewed Darwinbox company configuration binding has changed')
  const config = await read(CURRENT_DARWINBOX_CONFIG)
  return held(config, 'company-configuration')
}
