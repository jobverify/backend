import { createHash } from 'node:crypto'

import { hasLiteralActiveKekaConfiguration, unhandledKekaGeography } from '../../scraper-support/shared/kekaCurrentSourceScope.js'
import { nativeCountryName, nativeDate, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { normalizeVerifiedFirstPartyKekaJobs } from '../../scraper-support/shared/verifiedFirstPartyKeka.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

import provider from './provider.js'

const tenant = '77f58314-884f-44b7-bd7a-b8f9b34b6038'
const kekaOrigin = 'https://tarento.keka.com'
const employer = 'Tarento Technologies'
export const portalUrl = kekaOrigin + '/careers/'
const detailClient = 'https://cdn.keka.com/careers/v/2026/scripts/app/app.min.js'
const portalClient = `${portalUrl}api/embedjobs/js/${tenant}`
const portalInfo = portalUrl + 'api/organization/default/careerportalinfo'
const grouping = `${portalUrl}api/embedjobs/grouplinkstatus/${tenant}`
export const activeUrl = `${portalUrl}api/embedjobs/default/active/${tenant}`
const documentPath = new RegExp(`^/ats/documents/${tenant}/careerportal/[a-f0-9]{32}\\.html$`)
const detailDigest = 'e2585ba1c4a259792330b7524042e3376994836454234a6da414eb1eeaaf315f'
const portalDigest = '176878893ddcd1a0dabb3b84d1c8a98bde7c16c6ace1af2871db06c741fa022b'
const digest = script => createHash('sha256').update(script).digest('hex')
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

export function kekaBoardContentType(url) {
  if ([portalInfo, grouping, activeUrl].includes(url)) return 'application/json'
  if (url === detailClient) return 'application/x-javascript'
  if (url === portalClient) return 'text/js'
  if (url === portalUrl || url.startsWith(kekaOrigin) && documentPath.test(url.slice(kekaOrigin.length))) return 'text/html'
  return null
}

const activeScript = node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'nomodule')
  && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type))

export function hasPublicBoardNavigation(doc) {
  return doc.nodes(node => node.tag === 'a' && node.attrs.id === 'home' && doc.text(node) === employer).length === 1
    && doc.nodes(node => node.tag === 'a' && node.attrs.id === 'all-jobs'
      && doc.text(node) === 'View all job openings' && !Object.hasOwn(node.attrs, 'href')).length === 1
    && doc.nodes(node => activeScript(node) && node.attrs.src === detailClient).length === 1
}

export async function readKekaBinding(read, fresh = false) {
  // The reviewed detail client binds the visible all-jobs control to this tenant's default board.
  requireNative(digest(await read(detailClient, fresh)) === detailDigest, 'Tarento Keka detail navigation changed')
  const shell = readNativeDocument(await read(portalUrl, fresh))
  oneNative(shell.nodes(node => node.attrs.id === 'content-container'), 'Tarento Keka portal container')
  const paths = shell.nodes(node => activeScript(node) && !node.attrs.src)
    .map(node => /^\s*fetch\(\s*['"]([^'"]+)['"]\s*\)\s*\.then\(/.exec(node.raw ?? '')?.[1])
    .filter(path => path && documentPath.test(path))
  const documentUrl = kekaOrigin + oneNative(paths, 'declared Tarento Keka portal document')
  const portalHtml = await read(documentUrl, fresh)
  const portal = readNativeDocument(portalHtml)
  requireNative(hasLiteralActiveKekaConfiguration(portalHtml, { identifier: tenant, kekaRootUrl: portalUrl, targetContainer: '#khembedjobs' })
    && portal.nodes(node => activeScript(node) && node.attrs.src === portalClient).length === 1,
  'Tarento Keka portal tenant or renderer changed')

  const [renderer, identity, group] = await Promise.all([read(portalClient, fresh), read(portalInfo, fresh), read(grouping, fresh)])
  requireNative(digest(renderer) === portalDigest, 'Tarento Keka listing renderer changed')
  const metadata = JSON.parse(identity)
  requireNative(metadata?.name === employer && metadata.shortName === employer && metadata.careersPortalDomain === 'tarento.keka.com'
    && JSON.parse(group)?.isGroupLinked === false, 'Tarento Keka employer or board scope changed')
  return documentUrl
}

const normalizerConfig = {
  source: provider.source, companyName: provider.companyName, officialUrl: provider.companyCareerPage,
  kekaRootUrl: portalUrl, portalShellUrl: portalUrl, handoffUrl: portalUrl, handoffType: 'portal-link',
  identifier: tenant, portalName: 'default', portalIdentity: { name: employer, shortName: employer, domain: 'tarento.keka.com' },
}

export function readKekaRoster(body, observedAt) {
  const data = JSON.parse(body)
  requireNative(Array.isArray(data) && data.length <= 250
    && data.every(row => row && !unhandledKekaGeography(row).length), 'Unexpected Tarento public Keka roster shape')
  const india = new Set(normalizeVerifiedFirstPartyKekaJobs(data, normalizerConfig).map(job => job.jobId))
  return data.map(raw => {
    const id = String(raw.id)
    const { iso } = nativeDate(raw.publishedOn, { required: true })
    requireNative(Date.parse(iso) <= Date.parse(observedAt), 'Future Tarento Keka publication date')
    return {
      id, india: india.has(id), date: iso,
      row: {
        id, title: clean(raw.title), url: portalUrl + 'jobdetails/' + id,
        worksites: raw.jobLocations.map(site => ({
          label: clean(site.name) || clean(site.city), city: clean(site.city), state: clean(site.state), country: nativeCountryName(site.countryCode),
        })),
        description: raw.description, department: clean(raw.departmentName) || null,
        experience: clean(raw.experience) || null, publishedOn: raw.publishedOn,
      },
    }
  }).sort((left, right) => left.id.localeCompare(right.id))
}
