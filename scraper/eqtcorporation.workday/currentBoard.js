import { collectCurrentHostedBoard, hostedBoardGap } from '../../scraper-support/native-sources/declaredGreenhouse/currentHostedBoard.js'
import { decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseCountryLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { greenhouseUsWorksiteScope } from '../../scraper-support/utils/greenhouseWorksiteCountry.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS = 'https://www.eqt.com/careers'
export const EMBED = 'https://boards.greenhouse.io/embed/job_board/js?for=eqtcorporation'
export const BOARD = 'https://job-boards.greenhouse.io/embed/job_board?for=eqtcorporation'
export const FEED = 'https://boards-api.greenhouse.io/v1/boards/eqtcorporation/jobs?content=true'
const company = 'EQT Corporation'
const profile = {
  company, careers: CAREERS, embed: EMBED, board: BOARD, feed: FEED,
  employerTitle: 'Careers at EQT | Drive Innovation and Fuel the Future', employerHeading: 'Join our Qrew',
  boardTitle: 'Jobs at EQT Corporation', boardHeading: 'Current Openings at EQT Corporation',
  roleUrl: id => `https://job-boards.greenhouse.io/eqtcorporation/jobs/${id}`,
}
const reviewedMultiLocations = new Map([
  ['Canonsburg, PA/West Virginia', /^Position may be home-based within 30 miles of an EQT office in Pittsburgh, Southpointe, Waynesburg, PA, or Bridgeport, WV\.$/i],
  ['Canonsburg, PA/Houston, TX', /^Work Location\s*:\s*Hybrid in Canonsburg, PA or Houston, TX\.?$/i],
])

function reviewedWorksite(record, provider) {
  if (hasUnhandledGreenhouseGeography(record) || greenhouseCountryLabels(record).length) return null
  const published = record.location.name
  const location = published.replace(/^Hybrid\s+-\s+/i, '')
  const native = { ...record, location: { ...record.location, name: location } }
  const proof = greenhouseUsWorksiteScope(native, provider)
  if (proof?.country === 'US') return { country: 'US', method: 'native-structured-us-worksite-and-office' }

  const expected = reviewedMultiLocations.get(location)
  if (!expected || !Array.isArray(record.offices) || !record.offices.length
    || record.offices.some(office => typeof office.location !== 'string' || !office.location.endsWith(', United States'))) return null
  const description = readNativeDocument(decodeNativeEntities(record.content ?? ''))
  const locations = description.nodes(node => node.tag === 'p' || node.tag === 'li').map(node => description.text(node))
  return locations.some(line => expected.test(line)) ? { country: 'US', method: 'native-office-and-authored-multiple-us-worksites' } : null
}

export async function runCurrentBoard(provider, options = {}) {
  const native = createPublishingGapAtsScraper(provider)
  if (options.fetchJson) return native.run({ fetchJson: options.fetchJson, signal: options.signal })

  const { roles, payload, pagesFetched, signal } = await collectCurrentHostedBoard(profile, options)
  const qualified = [], prospectIds = []
  for (const { card, record } of roles) {
    if (isGreenhouseProspectPost(record)) prospectIds.push(card.id)
    else qualified.push({ ...card, worksite: reviewedWorksite(record, provider) })
  }
  const jobs = await native.run({ signal, fetchJson: async url => {
    if (url !== FEED) throw hostedBoardGap(company, 'The native extractor requested an undeclared route')
    return payload
  } })
  const unresolved = qualified.filter(record => !record.worksite)
  const listingComplete = !unresolved.length
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence, source: provider.source,
    configuredPostCount: roles.length, configuredVacancyCount: qualified.length, qualified, prospectIds,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: listingComplete ? 'complete-inventory' : 'coverage-gap', surface: BOARD,
    firstParty: true, listingComplete, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: roles.length,
    indiaFacetCount: listingComplete ? 0 : null, verifiedAt: new Date().toISOString(),
    reason: listingComplete ? 'Complete EQT Corporation board with verified foreign vacancy worksites.'
      : `Country scope remains unverified for ${unresolved.length} of ${qualified.length} EQT Corporation vacancies.` })
}
