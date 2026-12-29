import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { WORKDAY_COUNTRY_INVENTORY_PROOF, hasRecognizedWorkdayCountry } from '../../scraper-support/myworkday/countryInventoryProof.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const boardUrl = 'https://dataminr.wd12.myworkdayjobs.com/Dataminr'
const officeUrl = 'https://www.dataminr.com/company/contact/'
const rolePath = '/job/New-York-NY/Senior-Research-Scientist_JR2128-1'
const roleUrl = `${boardUrl}${rolePath}`
const nativeRoleUrl = new URL(`/wday/cxs/dataminr/Dataminr${rolePath}`, boardUrl).href
const roleLocations = ['New York, NY', 'UK', 'IRE', 'London, UK', 'Arlington, VA']

async function readPublicDocument(url, mime, { signal, fetchImpl }) {
  const original = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: Error('Dataminr worksite proof exceeded the byte limit'),
    fetchImpl: async (requested, options) => {
      const response = await fetchImpl(requested, { ...options, credentials: 'omit', cache: 'no-store' })
      try {
        await requireNativeHttpResponse(response, requested, { context: 'Dataminr worksite proof', signal: options.signal, callerSignal: signal })
      } catch (error) {
        if (error.status === 202) error.abortRetries = true
        throw error
      }
      return response
    },
  })
  if (!mime.test(original.headers['content-type'] ?? '')) return null
  const bytes = Buffer.from(original.bodyBase64, 'base64')
  return { text: bytes.toString('utf8'), sha256: createHash('sha256').update(bytes).digest('hex') }
}

function declaresOfficePage(html, careersUrl) {
  try {
    const document = readNativeDocument(html)
    return document.nodes((node) => node.tag === 'a' && node.attrs.href && /\bcontact\b/i.test(document.text(node)))
      .some((node) => new URL(node.attrs.href, careersUrl).href === officeUrl)
  } catch { return false }
}

function confirmsDublinOffice(html) {
  try {
    const document = readNativeDocument(html)
    const officeSections = document.nodes((node) => node.tag === 'section'
      && document.nodes((child) => child.tag === 'h2' && document.text(child) === 'Our locations', node).length === 1)
    if (officeSections.length !== 1) return false
    const dublin = document.nodes((node) => document.hasClass(node, 'location-item')
      && document.nodes((child) => document.hasClass(child, 'h3') && document.text(child) === 'Dublin', node).length === 1, officeSections[0])
    if (dublin.length !== 1) return false
    const countries = document.nodes((node) => document.hasClass(node, 'h6'), dublin[0]).map((item) => document.text(item))
    return isDeepStrictEqual(countries, ['Ireland'])
  } catch { return false }
}

function confirmsNativeRole(text) {
  try {
    const { jobPostingInfo: role, hiringOrganization } = JSON.parse(text)
    const primary = role?.jobRequisitionLocation?.country
    if (role?.jobPostingSiteId !== 'Dataminr' || role.jobReqId !== 'JR2128' || role.title !== 'Senior Research Scientist'
      || role.externalUrl !== roleUrl || hiringOrganization?.name !== 'Dataminr, Inc.' || role.posted !== true || role.canApply !== true
      || primary?.alpha2Code !== 'US' || !hasRecognizedWorkdayCountry(primary) || !hasRecognizedWorkdayCountry(role.country)
      || primary.id !== role.country?.id || primary.descriptor !== role.country?.descriptor
      || !Array.isArray(role.additionalLocations) || !isDeepStrictEqual([role.location, ...role.additionalLocations], roleLocations)) return false
    const criteria = extractActiveDescription(role.jobDescription)?.replace(/\s+/g, ' ')
    return Boolean(criteria?.includes('This is a hybrid role that can be based in any of our global offices including New York City, Arlington, VA, London or Dublin.'))
  } catch { return false }
}

export async function reconcileCurrentDataminrBoard(jobs, { signal, careersUrl, fetchImpl = fetch }) {
  const inventory = readInventoryEvidence(jobs)
  const proof = jobs[WORKDAY_COUNTRY_INVENTORY_PROOF]
  if (jobs.length || inventory?.status !== 'coverage-gap' || inventory.firstParty !== true || inventory.surface !== boardUrl
    || proof?.scope !== 'workday-board-union-country-proof' || proof.observedIndiaJobCount !== 0
    || !Array.isArray(proof.boards) || proof.boards.length !== 1) return jobs
  const [board] = proof.boards
  const { initial, closing } = board.reconciliation ?? {}
  if (board.tenant !== 'dataminr' || board.site !== 'Dataminr' || board.scope !== 'global-unfiltered' || board.observedIndia !== 0
    || board.stableReportedTotal !== true || !Number.isSafeInteger(board.reportedTotal) || board.reportedTotal < 0
    || initial?.count !== board.reportedTotal || closing?.count !== board.reportedTotal
    || typeof initial.sha256 !== 'string' || initial.sha256 !== closing.sha256) return jobs

  let worksite = null
  if (board.countryScopeComplete !== true) {
    const holds = board.unresolvedCountryRoles
    const [held] = holds ?? []
    if (holds?.length !== 1 || held?.requisitionId !== 'JR2128' || held.url !== roleUrl
      || !isDeepStrictEqual(held.locations, roleLocations)
      || held.reason !== 'CXS job locations do not establish India or foreign scope: IRE') return jobs

    const options = { signal, fetchImpl }
    const html = /^text\/html(?:;|$)/i
    const careers = await readPublicDocument(careersUrl, html, options)
    if (!careers || !declaresOfficePage(careers.text, careersUrl)) return jobs
    const office = await readPublicDocument(officeUrl, html, options)
    if (!office || !confirmsDublinOffice(office.text)) return jobs
    const nativeRole = await readPublicDocument(nativeRoleUrl, /^application\/json(?:;|$)/i, options)
    if (!nativeRole || !confirmsNativeRole(nativeRole.text)) return jobs
    worksite = { requisitionId: held.requisitionId, roleUrl, location: 'IRE', office: 'Dublin', country: 'Ireland',
      nativeRoleUrl, nativeRoleSha256: nativeRole.sha256, officeUrl, officeSha256: office.sha256,
      careersUrl, careersSha256: careers.sha256 }
  }

  signal?.throwIfAborted()
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'dataminr', board: boardUrl, verifiedConfiguredBoardIndiaJobCount: 0, observedBoardRoleCount: board.reportedTotal,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false, worksite,
  } })
  return attachInventoryEvidence(jobs, { ...inventory, status: 'verified-empty', listingComplete: true,
    lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: 'Complete current Dataminr Workday board and verified role worksites establish zero India roles on the configured board',
  })
}
