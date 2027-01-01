import { collectCurrentHostedBoard, hostedBoardGap } from '../../scraper-support/native-sources/declaredGreenhouse/currentHostedBoard.js'
import { decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseCountryLabels, greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { greenhouseUsWorksiteScope } from '../../scraper-support/utils/greenhouseWorksiteCountry.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS = 'https://www.eqt.com/careers'
export const EMBED = 'https://boards.greenhouse.io/embed/job_board/js?for=eqtcorporation'
export const BOARD = 'https://job-boards.greenhouse.io/embed/job_board?for=eqtcorporation'
export const FEED = 'https://boards-api.greenhouse.io/v1/boards/eqtcorporation/jobs?content=true'
const company = 'EQT Corporation'
const canonsburgFieldWork =
  /^Work Location:\s*This position includes a hybrid work arrangement, including remote collaboration \(\d{1,2}[-–]\d{1,2}% of the time\), and regular field support across the asset footprint \([1-9]\d?[-–]\d{1,2}% of the time\)\.$/i
const singleOffice = record => Array.isArray(record.offices) && record.offices.length === 1 ? record.offices[0] : null
const paragraphs = document => document.nodes(node => node.tag === 'p' || node.tag === 'li').map(node => document.text(node))
const jobDescription = record => readNativeDocument(decodeNativeEntities(record.content ?? ''))
const isCanonsburgHybridCandidate = record => {
  const office = singleOffice(record)
  return record.location?.name === 'Remote' && office?.id === 4029257008
    && office.name === 'Hybrid - Canonsburg - ETRN' && office.location === 'Canonsburg, Pennsylvania, United States'
}
const profile = {
  company, careers: CAREERS, embed: EMBED, board: BOARD, feed: FEED,
  employerTitle: 'Careers at EQT | Drive Innovation and Fuel the Future', employerHeading: 'Join our Qrew',
  boardTitle: 'Jobs at EQT Corporation', boardHeading: 'Current Openings at EQT Corporation',
  roleUrl: id => `https://job-boards.greenhouse.io/eqtcorporation/jobs/${id}`,
  confirmHostedRole: record => isCanonsburgHybridCandidate(record) && paragraphs(jobDescription(record)).some(line => canonsburgFieldWork.test(line)),
  confirmHostedRoleEvidence(document, record) {
    const fromFeed = paragraphs(jobDescription(record)).filter(line => canonsburgFieldWork.test(line))
    const fromRole = paragraphs(document).filter(line => canonsburgFieldWork.test(line))
    return fromFeed.length === 1 && fromRole.length === 1 && fromRole[0] === fromFeed[0]
  },
}
const reviewedMultiLocations = new Map([
  ['Canonsburg, PA/West Virginia', /^Position may be home-based within 30 miles of an EQT office in Pittsburgh, Southpointe, Waynesburg, PA, or Bridgeport, WV\.$/i],
  ['Canonsburg, PA/Houston, TX', /^Work Location\s*:\s*Hybrid in Canonsburg, PA or Houston, TX\.?$/i],
])

function reviewedWorksite(record, provider, hostedRoleConfirmed) {
  if (hasUnhandledGreenhouseGeography(record)) return null
  const published = record.location.name
  const location = published.replace(/^Hybrid\s+-\s+/i, '')
  const assigned = singleOffice(record)?.location
  const taggedCountries = greenhouseCountryLabels(record)
  if (typeof assigned === 'string' && assigned.endsWith(', India') && location.endsWith(', India')
    && !taggedCountries.some(country => country !== 'India')
    && greenhouseLocationLabels(record).every(label => [assigned, published, 'India'].includes(label))
    && (location === assigned || location === assigned.split(',')[0] + ', India')) {
    return { country: 'IN', method: 'matching-native-india-worksite-and-office' }
  }
  if (taggedCountries.length) return null
  const native = { ...record, location: { ...record.location, name: location } }
  const proof = greenhouseUsWorksiteScope(native, provider)
  if (proof?.country === 'US') return { country: 'US', method: 'native-structured-us-worksite-and-office' }

  const hybrid = hostedRoleConfirmed && isCanonsburgHybridCandidate(record) && !record.metadata?.length
  const expected = hybrid ? canonsburgFieldWork : reviewedMultiLocations.get(location)
  if (!expected || !Array.isArray(record.offices) || !record.offices.length
    || record.offices.some(office => typeof office.location !== 'string' || !office.location.endsWith(', United States'))) return null
  const locations = paragraphs(jobDescription(record))
  return locations.some(line => expected.test(line)) ? {
    country: 'US',
    method: hybrid ? 'hosted-role-and-authored-hybrid-work-at-native-us-office' : 'native-office-and-authored-multiple-us-worksites',
  } : null
}

export async function runCurrentBoard(provider, options = {}) {
  const native = createPublishingGapAtsScraper(provider)
  if (options.fetchJson) return native.run({ fetchJson: options.fetchJson, signal: options.signal })

  const { roles, payload, corroborated, pagesFetched, signal } = await collectCurrentHostedBoard(profile, options)
  const qualified = [], prospectIds = []
  for (const { card, record } of roles) {
    if (isGreenhouseProspectPost(record)) prospectIds.push(card.id)
    else qualified.push({ ...card, worksite: reviewedWorksite(record, provider, corroborated.has(card.id)) })
  }
  const jobs = await native.run({ signal, fetchJson: async url => {
    if (url !== FEED) throw hostedBoardGap(company, 'The native extractor requested an undeclared route')
    return payload
  } })
  const unresolved = qualified.filter(record => !record.worksite)
  const indiaWorksites = qualified.filter(record => record.worksite?.country === 'IN').length
  const listingComplete = !unresolved.length && indiaWorksites === jobs.length
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence, source: provider.source,
    configuredPostCount: roles.length, configuredVacancyCount: qualified.length, qualified, prospectIds,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: listingComplete ? 'complete-inventory' : 'coverage-gap', surface: BOARD,
    firstParty: true, listingComplete, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: roles.length,
    indiaFacetCount: listingComplete ? indiaWorksites : null, verifiedAt: new Date().toISOString(),
    reason: listingComplete ? 'Complete EQT Corporation board with verified vacancy worksites.'
      : unresolved.length ? `Country scope remains unverified for ${unresolved.length} of ${qualified.length} EQT Corporation vacancies.`
        : 'The verified India worksites and returned EQT vacancies disagree.' })
}
