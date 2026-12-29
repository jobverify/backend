import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { provider } from './provider.js'

const { source, companyCareerPage, blueconchReferenceUrl, blueconchBrandUrl, productEngineeringUrl } = provider
const origin = new URL(companyCareerPage).origin
const brandRoute = [
  blueconchBrandUrl,
  `${origin}/softwareproductengineering`,
  `${origin}/en/softwareproductengineering`,
  `${origin}/en/ust-product-engineering/softwareproductengineering`,
  `${origin}/en/ust-engineering/product-engineering`,
  productEngineeringUrl,
]
const reviewedRuntime = '7a3c441a297b4368e7168f53d44323873b11a160d3567f2d4695187785c22646'
const reviewedInsertion = '918aa981cbf6065a9408ec6e33256524fc9a8a14113cf926cd06e975771d4d3d'
const articleHeading = 'UST BlueConch Wins Excellence Award for Best Security Practices in IT/ITES Sector'
const blueconch = /blue[\s_-]*conch/i
const specificHiring = /\b(?:jobs?|careers?|hiring|recruitment|vacanc(?:y|ies)|openings|apply)\b/i
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i

const sha256 = value => createHash('sha256').update(value).digest('hex')
const elements = node => node.children.filter(child => typeof child !== 'string')
const allElements = node => [node, ...elements(node).flatMap(allElements)]
const fail = message => firstPartyFailure(source, message)
function need(ok, message) {
  if (!ok) throw fail(message)
}
function one(nodes, label) {
  need(nodes.length === 1, `Expected one ${label}`)
  return nodes[0]
}

function completionScript(document) {
  let initialized = false
  const completions = []
  for (const script of document.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule'))) {
    let program = script.raw ?? ''
    if (program.startsWith('$RB=[];')) {
      const index = program.lastIndexOf(';$RC(') + 1
      need(!initialized && index > 0 && sha256(program.slice(0, index)) === reviewedRuntime,
        'The reviewed UST React completion runtime changed')
      initialized = true
      program = program.slice(index)
    }
    if (initialized && program === '$RC("B:0","S:0")') completions.push(script)
  }
  return one(completions, 'reviewed UST main-content completion')
}

function completedSegment(html, raw, nodes, body, segment, completion) {
  const authored = html.slice(segment.sourceOpenEnd, segment.sourceCloseStart)
  if (authored.trim() !== '<template id="P:1"></template>') return authored

  // Newsroom and service pages first insert their body into the otherwise
  // empty main segment, which the separately reviewed completion then shows.
  const placeholder = one(nodes.filter(node => node.attrs.id === 'P:1'), 'UST content insertion placeholder')
  const inserted = one(nodes.filter(node => node.attrs.id === 'S:1'), 'UST inserted main content')
  const script = one(raw.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule') && sha256(node.raw ?? '') === reviewedInsertion),
  'reviewed UST main-content insertion')
  need(elements(segment).includes(placeholder) && placeholder.tag === 'template'
    && inserted.tag === 'div' && inserted.sourceNamespace === 'html' && Object.hasOwn(inserted.attrs, 'hidden')
    && Object.keys(inserted.attrs).length === 2 && elements(body).includes(inserted) && elements(body).includes(script)
    && placeholder.sourceEnd <= script.sourceStart && inserted.sourceEnd <= script.sourceStart
    && script.sourceEnd <= completion.sourceStart, 'The UST main-content insertion is not bound to its completion')
  return html.slice(inserted.sourceOpenEnd, inserted.sourceCloseStart)
}

function completedPublisher(html, url, expectedTitle, expectedHeading) {
  const raw = readNativeDocument(html, { sourceRanges: true })
  const root = one(raw.nodes(node => node.tag === 'root'), 'document root')
  const nodes = allElements(root)
  const head = one(raw.nodes(node => node.tag === 'head'), 'active document head')
  const body = one(raw.nodes(node => node.tag === 'body'), 'active document body')
  const documentHtml = one(elements(root).filter(node => node.tag === 'html'), 'HTML document')
  const canonical = one(raw.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', head), 'official canonical')
  const title = one(raw.nodes(node => node.tag === 'title', head), 'official page title')
  const ogUrl = one(raw.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url', head), 'official social URL')
  const siteName = one(raw.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name', head), 'UST site name')
  need(elements(documentHtml).includes(head) && elements(documentHtml).includes(body)
    && !nodes.some(node => node.tag === 'base') && canonical.attrs.href === url && ogUrl.attrs.content === url
    && siteName.attrs.content === 'UST' && decodeNativeEntities(title.raw).trim() === expectedTitle,
  'The current first-party UST publisher identity changed')

  const main = one(raw.nodes(node => node.tag === 'main' && node.attrs.id === 'main-content'), 'UST main content')
  const marker = one(nodes.filter(node => node.attrs.id === 'B:0'), 'UST main boundary')
  const segment = one(nodes.filter(node => node.attrs.id === 'S:0'), 'UST rendered segment')
  const [firstElement, fallback] = elements(main)
  need(elements(main).length === 2 && firstElement === marker && marker.tag === 'template'
    && Object.keys(marker.attrs).length === 1 && fallback?.tag === 'div' && fallback.attrs.role === 'status'
    && fallback.attrs['aria-busy'] === 'true' && raw.text(fallback) === 'Loading'
    && html.slice(main.sourceOpenEnd, marker.sourceStart).trim() === '<!--$?-->'
    && html.slice(marker.sourceOpenEnd, marker.sourceCloseStart).trim() === ''
    && html.slice(marker.sourceEnd, fallback.sourceStart).trim() === ''
    && html.slice(fallback.sourceEnd, main.sourceCloseStart).trim() === '<!--/$-->',
  'The UST main loading boundary changed')
  const completion = completionScript(raw)
  need(segment.tag === 'div' && segment.sourceNamespace === 'html' && Object.hasOwn(segment.attrs, 'hidden')
    && Object.keys(segment.attrs).length === 2 && elements(body).includes(segment)
    && elements(body).includes(completion) && segment.sourceEnd <= completion.sourceStart,
  'The UST main segment is inert or is not bound to the reviewed completion')
  const content = readNativeDocument(completedSegment(html, raw, nodes, body, segment, completion))
  const heading = one(content.nodes(node => node.tag === 'h1'), 'completed UST page heading')
  need(content.text(heading) === expectedHeading, 'The completed UST publisher heading changed')
  return content
}

function checkNoOwnHiring(content) {
  const controls = content.nodes(node => ['a', 'button', 'form', 'h1', 'h2', 'h3'].includes(node.tag))
  need(!controls.some(node => {
    const value = [content.text(node), node.attrs.href, node.attrs.action, node.attrs['aria-label']].filter(Boolean).join(' ')
    return blueconch.test(value) && specificHiring.test(value)
  }), 'UST now declares a BlueConch-specific hiring control requiring verification')
}

export async function runCurrentUstBlueConch({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const receipts = []
  const read = async (url, status = 200) => {
    const response = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: 15000, overflowError: fail('UST public response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; JobverifyCareerScraper/1.0)',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      } }),
    })
    const bytes = Buffer.from(response.bodyBase64, 'base64')
    const location = response.headers.location
    receipts.push({ url, finalUrl: response.url, status: response.status, sha256: sha256(bytes),
      ...(location ? { location } : {}) })
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => response.headers[header]?.trim().toLowerCase() === 'challenge')
      || challengeTitle.test(bytes.subarray(0, 16384).toString('utf8'))
    const login = response.status >= 300 && response.status < 400 && loginLocation.test(location ?? '')
    if (challenge || login || accessStatuses.has(response.status)) {
      throw firstPartyFailure(source, 'The current UST publisher refused public access', {
        status: response.status, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, receipts,
      })
    }
    need(response.url === url && response.status === status, 'The current UST response destination or HTTP status changed')
    if (status === 301) return location
    need(/^text\/html(?:;|$)/i.test(response.headers['content-type'] ?? ''), 'The current UST document MIME changed')
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  }

  const careers = completedPublisher(await read(companyCareerPage), companyCareerPage,
    'Careers @ UST | Explore Your Passion - UST', 'Explore your passion, Create lasting change')
  checkNoOwnHiring(careers)
  const reference = completedPublisher(await read(blueconchReferenceUrl), blueconchReferenceUrl,
    'UST BlueConch Wins National Award for Best Security Practices', articleHeading)
  need(reference.nodes(node => node.tag === 'p' && /UST BlueConch, the product and platform engineering services arm of UST/i
    .test(reference.text(node))).length === 1,
  'The UST newsroom article no longer establishes the BlueConch business-unit reference')
  one(reference.nodes(node => node.tag === 'a' && node.attrs.href === blueconchBrandUrl), 'UST-published BlueConch route')
  checkNoOwnHiring(reference)
  for (const [index, url] of brandRoute.slice(0, -1).entries()) {
    const destination = await read(url, 301)
    need(typeof destination === 'string' && URL.canParse(destination, url)
      && new URL(destination, url).href === brandRoute[index + 1],
    'The UST-published BlueConch redirect chain changed')
  }
  const engineering = completedPublisher(await read(productEngineeringUrl), productEngineeringUrl,
    'Product Engineering Services and Solutions | UST', 'Product engineering services')
  checkNoOwnHiring(engineering)
  signal?.throwIfAborted()

  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, receipts, publisherVerified: true, blueconchReferenceVerified: true, resolvedBrandUrl: productEngineeringUrl,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: companyCareerPage, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: receipts.length, verifiedAt: now(),
    reason: 'ust-blueconch-specific-vacancy-inventory-unverified',
  })
}
