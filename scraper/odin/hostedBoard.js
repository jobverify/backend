import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'acorn'

import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const deployment = 'https://cdn.ashbyprd.com/frontend_non_user/02c439a7cacc46afa1f3b19c8a75a57ac3b2dec7/'
const manifestUrl = deployment + '.vite/manifest.json'
const rendererFile = 'assets/index-Ctd6QKCH.js'
const rendererUrl = deployment + rendererFile
const integrity = 'sha384-p+RbKgfVuTvm84RtYxvZ/0qA8MEK/0x8jlpr2dg7jhWLYj4fLDq/yWZjTuOosOYH'
const loaderHash = 'a53247fdc8b59947b076bc9b7d491b7c0271414e5c2ddee80de9a1c2799d7f9a'

const requireOdin = (condition, message) => {
  if (!condition) throw new Error('Odin hosted board: ' + message)
}

function usesReviewedLoader(page) {
  if (!page.usable || !page.transportQualified || typeof page.originalText !== 'string') return false
  const doc = readNativeDocument(page.originalText)
  const scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && (!node.attrs.type || node.attrs.type === 'text/javascript' || node.attrs.type === 'application/javascript')
    && /^\s*window\.__appData\s*=/.test(node.raw ?? ''))
  if (scripts.length !== 1 || doc.nodes(node => node.tag === 'base').length) return false
  const script = scripts[0].raw
  const [initializer] = parse(script, { ecmaVersion: 'latest' }).body
  const loader = script.slice(initializer.end).trim()
  return createHash('sha256').update(loader).digest('hex') === loaderHash
}

async function readAsset(readPage, url, contentType) {
  const page = await readPage(url)
  requireOdin(page?.url === url && page.status === 200 && page.transportQualified !== false
    && contentType.test(page.headers?.['content-type'] ?? '') && typeof page.bodyBase64 === 'string',
  'the declared public renderer is unavailable')
  return Buffer.from(page.bodyBase64, 'base64')
}

function hasStableRole(row, earlier, observedAt) {
  return row.sourceBrandScopeQualified && row.sourceNativeDetailQualified && earlier?.sourceNativeDetailQualified
    && row.stableAcrossPhases && !row.sourceNativeCountryConflict && !row.sourceCountryScopeUnresolved
    && row.sourceNativeCountries?.length > 0 && Date.parse(row.postingDate) <= Date.parse(observedAt)
    && (!row.sourceNativeStructuredDatePosted || row.sourceNativeStructuredDatePosted === row.sourcePostingDate.slice(0, 10))
    && isDeepStrictEqual(earlier.sourceNativeBoardRecord, row.sourceNativeBoardRecord)
    && isDeepStrictEqual(earlier.sourceNativeOrganization, row.sourceNativeOrganization)
}

export async function readOdinHostedBoard(audit, { profile, readPage, observedAt }) {
  const { opening, closing, observations, observationHistory, rawPages } = audit
  const postingIds = [...(opening?.nativePostIds ?? [])].sort()
  requireOdin(opening?.qualified && closing?.qualified && postingIds.length > 0
    && isDeepStrictEqual(postingIds, [...closing.nativePostIds].sort())
    && isDeepStrictEqual(opening.publisherRoleLinks, closing.publisherRoleLinks)
    && isDeepStrictEqual(opening.originalNativeBoard.jobBoard, closing.originalNativeBoard.jobBoard)
    && [opening, closing].every(phase => phase.originalNativeBoard.maintenanceMode === false
      && phase.originalNativeBoard.routerPrefix === '/' && phase.originalNativeBoard.organization.customJobsPageUrl === null),
  'the public roster, publisher links or hosted board changed during collection')

  const byId = new Map(observations.map(row => [row.jobId, row]))
  const earlier = new Map(observationHistory.map(row => [row.id, row.earlier]))
  requireOdin(byId.size === postingIds.length && postingIds.every(id => byId.has(id) && hasStableRole(byId.get(id), earlier.get(id), observedAt)),
    'the roster contains a posting without stable native details, publication or geography')

  const ownedRoles = Object.keys(opening.publisherRoleLinks).map(id => byId.get(id))
  requireOdin(ownedRoles.length > 0 && ownedRoles.every(job => job?.sourceCurrentNativePostingIdentityQualified),
    'one or more company careers roles do not match the public board')
  const usesCurrentRenderer = url => {
    const reads = rawPages.filter(page => page.url === url)
    return reads.length === 2 && reads.every(usesReviewedLoader)
  }
  const witness = ownedRoles.find(job => usesCurrentRenderer(job.sourceUrl))
  requireOdin(witness && usesCurrentRenderer(profile.boardURL), 'the public role or board renderer changed')

  // This loader and its reviewed Ashby deployment render the role's public
  // "Back to Odin's Job Listings" link and the complete board from app data.
  const manifest = JSON.parse(await readAsset(readPage, manifestUrl, /^application\/json\b/i))
  const entry = manifest?.['index.html']
  requireOdin(entry?.isEntry === true && entry.file === rendererFile && entry.integrity === integrity,
    'the declared public renderer entry changed')
  const renderer = await readAsset(readPage, rendererUrl, /^(?:text|application)\/javascript\b/i)
  requireOdin('sha384-' + createHash('sha384').update(renderer).digest('base64') === integrity,
    'the public renderer integrity changed')

  return { postingIds, url: profile.boardURL, linkedFromRole: witness.sourceUrl, rendererUrl, rendererIntegrity: integrity }
}
