import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { qualifiedFirstPartyHTML } from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import { activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import THINKSYS_SOFTWARE_CATALOG from './catalog.js'

const { source, companyCareerPage } = THINKSYS_SOFTWARE_CATALOG
const emptyHeading = 'No current openings'
const emptyMessage = 'There are no open positions at the moment. Please check back later for future opportunities.'
const completionHash = '4009527b06902e2fcd3c2ce78c0652caf43bda1783d1577198d0c3919782c607'
const publisherTitle = 'Careers at ThinkSys - Shape Your Future in Tech'
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const sha256 = value => createHash('sha256').update(value).digest('hex')
const fail = message => firstPartyFailure(source, message)
const elements = node => node.children.filter(child => typeof child !== 'string')
function need(ok, message) {
  if (!ok) throw fail(message)
}
function one(items, label) {
  need(items.length === 1, `Expected one ${label}`)
  return items[0]
}
function allElements(node) {
  return [node, ...elements(node).flatMap(allElements)]
}

// The shared React projector qualifies empty placeholders. This exact source
// also contains a loading fallback, so verify the reviewed replacement and
// the original boundary before interpreting the completed server fragment.
function completedCareersFragment(html) {
  const raw = readNativeDocument(html, { sourceRanges: true })
  const root = one(raw.nodes(node => node.tag === 'root'), 'document root')
  const nodes = allElements(root)
  const body = one(raw.nodes(node => node.tag === 'body'), 'active body')
  const main = one(raw.nodes(node => node.tag === 'main'), 'active career content')
  const marker = one(nodes.filter(node => node.attrs.id === 'B:0'), 'careers boundary marker')
  const segment = one(nodes.filter(node => node.attrs.id === 'S:0'), 'careers completion segment')
  const fallback = elements(main).find(node => node.tag === 'div' && node.attrs.role === 'status'
    && node.attrs['aria-label'] === 'Loading careers page')
  need(marker.tag === 'template' && Object.keys(marker.attrs).length === 1
    && elements(main).length === 2 && elements(main)[0] === marker && elements(main)[1] === fallback
    && html.slice(main.sourceOpenEnd, marker.sourceStart).trim() === '<!--$?-->'
    && html.slice(marker.sourceOpenEnd, marker.sourceCloseStart).trim() === ''
    && html.slice(marker.sourceEnd, fallback.sourceStart).trim() === ''
    && html.slice(fallback.sourceEnd, main.sourceCloseStart).trim() === '<!--/$-->',
  'Current native careers loading boundary changed')
  const script = one(raw.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule') && sha256(node.raw ?? '') === completionHash), 'reviewed React completion')
  need(segment.tag === 'div' && segment.sourceNamespace === 'html' && Object.hasOwn(segment.attrs, 'hidden')
    && Object.keys(segment.attrs).length === 2 && elements(body).includes(segment) && elements(body).includes(script)
    && segment.sourceEnd <= script.sourceStart && script.raw.endsWith('$RC("B:0","S:0")'),
  'Current native careers completion is unbound or inert')
  return { raw, fragment: html.slice(segment.sourceOpenEnd, segment.sourceCloseStart) }
}

function flightModel(raw) {
  const rows = new Map()
  const scripts = raw.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule') && /^self\.__next_f\.push\(/.test(node.raw ?? ''))
  need(scripts.length > 0 && scripts.length <= 8, 'Missing or unexpected careers Flight frames')
  for (const script of scripts) {
    const match = /^self\.__next_f\.push\((\[1,"[^]*"\])\);?\s*$/.exec(script.raw)
    need(match && match[1].length <= 60000, 'Unreviewed executable in a careers Flight frame')
    let payload
    try { payload = JSON.parse(match[1]) } catch { throw fail('Invalid literal careers Flight frame') }
    need(payload.length === 2 && payload[0] === 1 && typeof payload[1] === 'string', 'Unexpected careers Flight payload')
    for (const line of payload[1].split('\n')) {
      const row = /^([\da-f]+):(.*)$/i.exec(line)
      if (!row || !['0', '23', '2f'].includes(row[1])) continue
      need(!rows.has(row[1]), 'Duplicate careers Flight record')
      try { rows.set(row[1], JSON.parse(row[2])) } catch { throw fail('Invalid careers Flight record') }
    }
  }
  const route = rows.get('0')?.c
  const section = rows.get('23')?.[3]
  const wrapper = section?.[3]?.children
  const inner = wrapper?.[3]?.children
  const children = inner?.[3]?.children
  const note = rows.get('2f')
  need(JSON.stringify(route) === '["","careers",""]' && section?.[1] === 'section'
    && wrapper?.[1] === 'div' && inner?.[1] === 'div' && Array.isArray(children) && children.length === 2
    && children[0]?.[1] === 'h2' && children[0]?.[3]?.children === emptyHeading
    && children[1] === '$L2f' && note?.[1] === 'p' && note?.[3]?.children === emptyMessage,
  'The current careers Flight model no longer confirms the explicit empty listing')
}

function verifyCurrentEmpty(html) {
  const page = qualifiedFirstPartyHTML(html, companyCareerPage, fail)
  need(page.title === publisherTitle, 'The canonical ThinkSys careers publisher title changed')
  const { raw, fragment } = completedCareersFragment(html)
  const published = readNativeDocument(fragment)
  const sections = published.nodes(node => node.tag === 'section')
  const heading = published.nodes(node => node.tag === 'h1')
  need(sections.length === 2 && heading.length === 1 && published.text(heading[0]) === 'Careers'
    && published.text(sections[1]) === `${emptyHeading} ${emptyMessage}`,
  'The completed public careers listing no longer declares an empty state')
  const reportedHeading = one(published.nodes(node => node.tag === 'h2', sections[1]), 'empty-state heading')
  const reportedNote = one(published.nodes(node => node.tag === 'p', sections[1]), 'empty-state message')
  need(published.text(reportedHeading) === emptyHeading && published.text(reportedNote) === emptyMessage
    && !published.nodes(node => ['a', 'article', 'button', 'form'].includes(node.tag)).length
    && activeIframeDeclarations(fragment).length === 0
    && activeRecruitmentNavigationDeclarations(fragment).length === 0
    && !raw.nodes(node => raw.hasClass(node, 'career-card') || node.tag === 'script'
      && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? '')).length,
  'An active role or recruiting control conflicts with the current empty listing')
  flightModel(raw)
}

export async function runCurrentThinksys({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const receipts = []
  for (const phase of ['opening', 'closing']) {
    const page = await boundedDeclaredPublicGet(companyCareerPage, {
      signal, timeoutMs: 15000, overflowError: fail('Careers response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      } }),
    })
    const bytes = Buffer.from(page.bodyBase64, 'base64')
    receipts.push({ phase, url: page.url, status: page.status, sha256: sha256(bytes), bytes: bytes.length })
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => page.headers[header]?.trim().toLowerCase() === 'challenge')
      || challengeTitle.test(bytes.subarray(0, 16384).toString('utf8'))
    const login = page.status >= 300 && page.status < 400 && loginLocation.test(page.headers.location ?? '')
    if (challenge || login || accessStatuses.has(page.status)) {
      throw firstPartyFailure(source, 'The current ThinkSys careers publisher refused public access', {
        status: page.status, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, receipts,
      })
    }
    need(page.url === companyCareerPage && page.status === 200 && /^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? ''),
      'Current careers response URL, HTTP status or MIME changed')
    verifyCurrentEmpty(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  }
  signal?.throwIfAborted()

  const jobs = []
  const observation = { source, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    ...observation, receipts, closingReconciled: true, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'verified-empty', surface: companyCareerPage, firstParty: true, listingComplete: true,
    lifecycleCleanupAllowed: false, pagesFetched: receipts.length, reportedTotal: 0,
    indiaFacetCount: null, verifiedAt: now(), reason: 'thinksys-completed-careers-declares-no-current-openings',
  })
}
