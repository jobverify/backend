import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead, readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PUBLISHER = 'https://juspay.io/careers'
const INDIA = 'https://juspay.io/in'
const API = 'https://joinus.juspay.in/api/careerJobOpening?limit=1000&isGlobal=true'
const CLIENT_PROFILE = 'e4ee11dce7f627a297ec5460e9c7420f4345bc55f7f49e916ad99ee0f068c27e'
const requireCurrent = (condition, message) => {if (!condition) throw Error('[juspay] '+message)}
const sha = body => createHash('sha256').update(body).digest('hex')

function currentDeclaration(html) {
  const head = activeHead(html), doc = readNativeDocument(html)
  requireCurrent(head.titles.length === 1 && head.titles[0] === 'Juspay | Explore career opportunities in payments tech'
    && head.metas.some(meta => meta.property === 'og:url' && meta.content === PUBLISHER), 'current publisher identity is missing')
  const islands = doc.nodes(node => node.tag === 'astro-island' && /^\/_astro\/JobListings\.[\w-]+\.js$/.test(node.attrs['component-url'] || ''))
  requireCurrent(islands.length === 1 && islands[0].attrs['component-export'] === 'default'
    && islands[0].attrs.client === 'load', 'active current jobs component is missing')
  const island = islands[0]
  const props = JSON.parse(island.attrs.props || '{}')
  requireCurrent(Array.isArray(props.jobData) && props.jobData.length === 2 && props.jobData[0] === 1
    && Array.isArray(props.jobData[1]) && props.jobData[1].length === 0, 'nonempty or unknown server jobs inventory cannot qualify zero')
  requireCurrent(doc.nodes(node => node.tag === 'h3' && doc.text(node) === 'No global job openings available at the moment', island).length === 1
    && doc.nodes(node => node.tag === 'p' && doc.text(node) === 'Please check back later for new opportunities.', island).length === 1
    && !doc.nodes(node => ['a','iframe','form'].includes(node.tag), island).length, 'current component empty state is missing or changed')
  requireCurrent(doc.nodes(node => node.tag === 'a' && node.attrs.href === '/in' && doc.text(node) === 'India').length > 0,
    'current India regional navigation is missing')
  return {publisher:PUBLISHER, indiaPublisher:INDIA, client:new URL(island.attrs['component-url'], PUBLISHER).href}
}

function regionalHandoff(html) {
  const doc = readNativeDocument(html)
  const links = [...new Set(doc.nodes(node => node.tag === 'a' && /careers/i.test(doc.text(node)))
    .map(node => new URL(node.attrs.href, INDIA).href))]
  requireCurrent(links.length === 1 && links[0] === PUBLISHER, 'India regional careers handoff changed')
  return links
}

function currentClient(code) {
  requireCurrent(typeof code === 'string' && Buffer.byteLength(code) < 1000000, 'current client body is invalid')
  const ast = parse(code, {ecmaVersion:'latest', sourceType:'module'})
  // The reviewed live component revalidates its server jobData through this one
  // fetch, has no additional feed/pagination, and groups that same inventory
  // into regional/global tabs. Compare executable structure without running it.
  requireCurrent(recruitmentProgramProfile(ast) === CLIENT_PROFILE, 'reviewed current renderer client contract changed')
  return {profile:CLIENT_PROFILE, api:API, pagination:'none-in-current-public-renderer', downloadedCodeExecuted:false}
}

function currentEmptyInventory(body) {
  const payload = JSON.parse(body)
  requireCurrent(payload && typeof payload === 'object' && !Array.isArray(payload)
    && Object.keys(payload).sort().join(',') === 'allJobs,summary'
    && Array.isArray(payload.allJobs) && payload.allJobs.length === 0, 'native inventory is nonempty or its empty contract changed')
  requireCurrent(payload.summary && Object.keys(payload.summary).sort().join(',') === 'count,totalCount'
    && payload.summary.count === 0 && payload.summary.totalCount === 1000, 'native inventory count contract changed')
  // Preserve the publisher's summary verbatim. The 1000-valued totalCount is
  // not used as a vacancy count: the complete current public renderer consumes
  // allJobs once, with no pagination, and both its server and API arrays are empty.
  return {nativeRecordCount:0, nativeSummary:payload.summary, requestLimit:1000}
}

export async function qualifyCurrentJuspayEmpty({html, fetchText, signal, now, sourceTimeoutMs = 45000, requestIntervalMs = 1000, maxRequests} = {}) {
  requireCurrent(maxRequests == null || maxRequests >= 8, 'eight current public reads are required for empty inventory')
  const allowed = new Set([PUBLISHER, INDIA]), receipts = []
  const observedAt = new Date(typeof now === 'function' ? now() : now || new Date()).toISOString()
  const transport = createBoundedPublicCareerTransport({source:'juspay', allowedURL:(url, method) => method === 'GET' && allowed.has(url),
    fetchText, signal, timeoutMs:sourceTimeoutMs, requestIntervalMs})
  const remember = (url, body) => {
    requireCurrent(typeof body === 'string' && Buffer.byteLength(body) <= 4*1024*1024, 'native response body bound reached')
    receipts.push({url, status:200, bodyBytes:Buffer.byteLength(body), bodySHA256:sha(body)})
    return body
  }
  const read = async url => remember(url, await transport.fetchText(url))
  try {
    const declaration = currentDeclaration(remember(PUBLISHER, html))
    allowed.add(declaration.client)
    const indiaHandoff = regionalHandoff(await read(INDIA))
    const client = currentClient(await read(declaration.client)); allowed.add(client.api)
    const inventory = currentEmptyInventory(await read(client.api))
    const closingDeclaration = currentDeclaration(await read(PUBLISHER))
    requireCurrent(JSON.stringify(closingDeclaration) === JSON.stringify(declaration), 'closing publisher inventory declaration changed')
    const closingHandoff = regionalHandoff(await read(INDIA))
    requireCurrent(JSON.stringify(closingHandoff) === JSON.stringify(indiaHandoff), 'closing India handoff changed')
    currentClient(await read(closingDeclaration.client))
    const closingInventory = currentEmptyInventory(await read(client.api))
    requireCurrent(JSON.stringify(closingInventory) === JSON.stringify(inventory), 'closing native inventory changed')
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {configurable:true, value:{source:'juspay', observedAt, declaration, indiaHandoff, client,
      ...inventory, inventoryKind:'public-native-records', nativePublicRecordCount:0, indiaRecordCount:0,
      serverRecordCount:0, sourceScopeComplete:true, publicInventoryComplete:true, lifecycleCleanupAllowed:true, receipts,
      scope:'current publisher-rendered public careers inventory reached from the India website', closingCensusMatched:true}})
    return attachInventoryEvidence(jobs, {status:'verified-empty', surface:PUBLISHER, firstParty:true, listingComplete:true,
      lifecycleCleanupAllowed:true, reportedTotal:0, indiaFacetCount:0, pagesFetched:receipts.length, verifiedAt:observedAt,
      reason:'current-India-careers-handoff;active-renderer-server-and-native-arrays-empty;stable-opening-closing-public-inventory'})
  } catch (error) {
    error.recruitmentObservations = {source:'juspay', sourceScopeComplete:false, lifecycleCleanupAllowed:false, receipts, unresolved:[error.message]}
    throw error
  } finally {transport.close()}
}
