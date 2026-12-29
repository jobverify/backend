import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublicTurboHireTransport } from '../../scraper-support/utils/turboHirePublicTransport.js'
import { MARICO_CATALOG } from './catalog.js'

export const BOARD_URL = MARICO_CATALOG.publicBoardUrl
const PUBLISHER_URL = MARICO_CATALOG.companyCareerPage
const ORIGIN = new URL(BOARD_URL).origin
const API = 'https://thapi.azurewebsites.net'
const ORG_ID = 'c8b87c7b-f2be-48de-b021-09633b15acf0'
const ANONYMOUS_URL = API + '/api/token/noauth'
const EMPLOYER_URL = API + '/api/publicorganizations?accountName=marico'
const LISTING_URL = API + '/api/careerpagev2/filteredjobs?orgId=' + ORG_ID + '&pageType=0'

// The board declares the main and runtime. Its reviewed public router resolves
// the five career page modules through that exact runtime.
const programs = {
  '/main.dc3801e9cf6e6912f0d5.chunk.js': 'f51e94c96d45eab4d4a13366dc94d2c9282baabc291c57627df3574869d769f4',
  '/runtime-main.384a7fc180452efaee81.js': '76c1ae4c07ecc8a3738fa4a4224c517986b18d3e9d90c0fc68e5d5c27589faf3',
  '/15.fb68c99fa42a3e1a9e5d.chunk.js': 'bd3f4bdd3f1fc61bec2be0565f8781f5f2cbfcc402146bce4abc696accba3e8d',
  '/17.6a2a6c8843ec0200b92e.chunk.js': 'cc2ad41a9156e5ac23b4f72a91e8d063ac2bca1c0de7a22618403f5927e47c90',
  '/33.a9ee6f0ff1a11e94b478.chunk.js': '36c1b36a519bff74e61c793da2907bb8ef72c248fe27b54d4cfaf51807188df5',
  '/67.ab490a1323b264c769f5.chunk.js': '0c4e68adbdb2031c2c95db57a11336d9ec1afaf61e3bcab95276755cfd0231eb',
  '/79.5dd8c20627f22ee5f662.chunk.js': 'a15bce83fc03bbc859b386fd21df15342bb539a82bf9af2a97d6b71c939c5e4b',
}
const boardScripts = [
  '/runtime-main.384a7fc180452efaee81.js',
  '/19.e0553d15ce3c7a8d6b06.chunk.js',
  '/34.a8cae235d846adbc80c3.chunk.js',
  '/main.dc3801e9cf6e6912f0d5.chunk.js',
]
const inventoryQuery = JSON.stringify({
  SortByV2: { Key: 'PostedDate', Order: 2 },
  ...Object.fromEntries(['BunitIds', 'Experience', 'JobTypes', 'JobTypeV2', 'Locations', 'CreatedDate', 'Compensation', 'Skills', 'ClientIds']
    .map(key => [key, { Value: null, FilterType: 0 }])),
  Keyword: '', Department: '', CustomFields: {},
})

function requireCurrent(condition, message) {
  if (!condition) throw new Error('Marico verified TurboHire ' + message)
}

export function extractActiveCareersHandoff(html) {
  const doc = readNativeDocument(html)
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href && /^apply now$/i.test(doc.text(node))
    && !Object.hasOwn(node.attrs, 'disabled') && node.attrs['aria-disabled']?.toLowerCase() !== 'true')
  const urls = [...new Set(anchors.map(node => URL.canParse(node.attrs.href, PUBLISHER_URL)
    ? new URL(node.attrs.href, PUBLISHER_URL) : null).map(url => url?.href))]
  return urls.length === 1 ? urls[0] ?? null : null
}

function verifyBoard(html) {
  const doc = readNativeDocument(html)
  const roots = doc.nodes(node => node.tag === 'div' && node.attrs.id === 'root')
  const titles = activeHead(html).titles
  requireCurrent(roots.length === 1 && titles.length === 1 && titles[0] === 'Marico', 'board identity changed')
  requireCurrent(doc.nodes(node => node.tag === 'base').length === 0, 'board base URL changed')
  const local = doc.nodes(node => node.tag === 'script' && node.attrs.src && URL.canParse(node.attrs.src, BOARD_URL))
    .filter(node => new URL(node.attrs.src, BOARD_URL).origin === ORIGIN)
  requireCurrent(isDeepStrictEqual(local.map(node => node.attrs.src), boardScripts)
    && local.every(node => !Object.hasOwn(node.attrs, 'nomodule') && !node.attrs.type), 'board program declarations changed')
  requireCurrent(doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && node.raw.includes('JobPosting') || node.tag === 'a' && /\/job\/publicjobs\//.test(node.attrs.href ?? '')).length === 0,
  'board carries a separate role declaration')
}

function employerIdentity(payload) {
  requireCurrent(payload?.OrgID === ORG_ID && payload.OrgName === 'Marico'
    && payload.OrgURL === 'https://marico.com/global' && payload.CareerPageSubdomain === 'marico'
    && payload.IsCareerPagePublished === true, 'public employer identity changed')
  requireCurrent(Array.isArray(payload.CareerPages), 'public employer career pages are unavailable')
  const boards = payload.CareerPages.filter(page => page.Type === 'CAREER_PAGE')
  requireCurrent(boards.length === 1 && boards[0].BannerText === 'Careers At Marico', 'published career page changed')
  return { id: payload.OrgID, name: payload.OrgName, companyUrl: payload.OrgURL, careerPage: boards[0] }
}

export function readInventorySnapshot(payload) {
  const keys = ['JobsPromotedSinceLastVisit', 'Result', 'Total']
  requireCurrent(payload && isDeepStrictEqual(Object.keys(payload).sort(), keys)
    && Number.isSafeInteger(payload.Total) && payload.Total >= 0
    && Array.isArray(payload.Result) && payload.Total === payload.Result.length
    && Number.isSafeInteger(payload.JobsPromotedSinceLastVisit) && payload.JobsPromotedSinceLastVisit >= 0,
  'unfiltered public inventory shape or completeness changed')
  return payload
}

export async function collectCurrentTurboHire({ verifyPublisher, fetchText, fetchJson, fetchImpl, signal,
  now = () => new Date().toISOString() }) {
  const getUrls = new Set([PUBLISHER_URL, BOARD_URL, ANONYMOUS_URL, EMPLOYER_URL,
    ...Object.keys(programs).map(name => ORIGIN + name)])
  const transport = createPublicTurboHireTransport({ source: 'Marico', signal, fetchImpl, fetchText, fetchJson,
    allowedURL: (url, method, body) => method === 'GET' ? getUrls.has(url)
      : method === 'POST' && url === LISTING_URL && body === inventoryQuery })
  const headers = { Origin: ORIGIN, Referer: BOARD_URL }
  try {
    verifyBoard(await transport.fetchText(BOARD_URL))
    for (const [pathname, expected] of Object.entries(programs)) {
      const body = await transport.fetchScript(ORIGIN + pathname)
      requireCurrent(createHash('sha256').update(body).digest('hex') === expected, 'reviewed public client changed')
    }
    const anonymous = await transport.fetchJson(ANONYMOUS_URL, { headers })
    requireCurrent(typeof anonymous?.access_token === 'string' && anonymous.access_token.length > 0
      && anonymous.token_type?.toLowerCase() === 'bearer' && anonymous.expires_in > 0 && anonymous.ShouldRedirect === false,
    'anonymous public visitor declaration changed')
    const anonymousHeaders = { ...headers, Authorization: 'Bearer ' + anonymous.access_token }
    const readPhase = async () => {
      const employer = employerIdentity(await transport.fetchJson(EMPLOYER_URL, { headers: anonymousHeaders }))
      const listing = readInventorySnapshot(await transport.fetchJson(LISTING_URL, { method: 'POST', body: inventoryQuery,
        headers: { ...anonymousHeaders, 'Content-Type': 'application/json;charset=UTF-8' } }))
      return { employer, listing }
    }
    const opening = await readPhase()
    verifyBoard(await transport.fetchText(BOARD_URL))
    const closing = await readPhase()
    requireCurrent(verifyPublisher(await transport.fetchText(PUBLISHER_URL)), 'official careers handoff changed before closing')
    const reconciled = isDeepStrictEqual(opening, closing)
    const complete = reconciled && opening.listing.Total === 0 && opening.listing.JobsPromotedSinceLastVisit === 0
    const jobs = attachInventoryEvidence([], {
      status: complete ? 'verified-empty' : 'coverage-gap', surface: BOARD_URL, firstParty: true, listingComplete: complete,
      lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: complete ? 0 : null, indiaFacetCount: null, verifiedAt: now(),
      reason: complete ? 'Current Marico TurboHire career board returned the same unfiltered zero inventory twice'
        : 'Marico TurboHire employer inventory changed or needs public role detail verification',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      configuredBoardInventoryComplete: complete, openingBoardCount: opening.listing.Total, closingBoardCount: closing.listing.Total,
      closingReconciled: reconciled, companyGlobalTotal: null, companyIndiaTotal: null,
      lifecycleCleanupAllowed: false, applicationInteractions: 0,
    } })
    return jobs
  } finally {
    transport.close()
  }
}
