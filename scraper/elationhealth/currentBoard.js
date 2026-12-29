import { collectCurrentHostedBoard, hostedBoardGap } from '../../scraper-support/native-sources/declaredGreenhouse/currentHostedBoard.js'
import { greenhouseCountryLabels, greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS = 'https://www.elationhealth.com/about-us/careers/'
export const EMBED = 'https://boards.greenhouse.io/embed/job_board/js?for=elationhealth'
export const BOARD = 'https://job-boards.greenhouse.io/embed/job_board?for=elationhealth'
export const FEED = 'https://boards-api.greenhouse.io/v1/boards/elationhealth/jobs?content=true'
const company = 'Elation Health'
const profile = {
  company, careers: CAREERS, embed: EMBED, board: BOARD, feed: FEED, roleUrl: id => CAREERS + '?gh_jid=' + id,
  employerTitle: 'Careers at Elation Health', employerHeading: 'Position Openings',
  boardTitle: 'Jobs at Elation Health', boardHeading: 'Current openings at Elation Health',
}

const remoteWorksites = new Map([
  ['Canada - Remote', ['CA']],
  ['US - Remote', ['US']],
  ['US- Remote', ['US']],
  ['US or Canada - Remote', ['US', 'CA']],
])

function worksite({ card, record }) {
  if (isGreenhouseProspectPost(record)) throw hostedBoardGap(company, 'The rendered native vacancy roster included a prospect post')
  const office = record.offices?.length === 1 && record.offices[0]
  const cleanLocation = !hasUnhandledGreenhouseGeography(record) && !greenhouseCountryLabels(record).length
    && office?.id === 75585 && office.name === 'Remote' && office.location === null
    && greenhouseLocationLabels(record).every(label => label === 'Remote' || label === card.location)
  const countries = cleanLocation ? [...(remoteWorksites.get(card.location) || [])] : []
  if (countries.length && card.location === 'US or Canada - Remote'
    && /\bThis role is open to candidates in the US, Canada, and New Zealand\./i.test(record.content ?? '')) countries.push('NZ')
  return { ...card, countries }
}

export async function runCurrentBoard(provider, options = {}) {
  const native = createPublishingGapAtsScraper(provider)
  if (options.fetchJson) return native.run({ fetchJson: options.fetchJson, signal: options.signal })

  const { roles, payload, pagesFetched, signal } = await collectCurrentHostedBoard(profile, options)
  const qualified = roles.map(worksite)
  const jobs = await native.run({ signal, fetchJson: async url => {
    if (url !== FEED) throw hostedBoardGap(company, 'The native extractor requested an undeclared route')
    return payload
  } })
  const unresolved = qualified.filter(record => !record.countries.length)
  const listingComplete = !unresolved.length
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence, source: provider.source,
    configuredBoardTotal: qualified.length, qualified, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: listingComplete ? 'complete-inventory' : 'coverage-gap', surface: BOARD,
    firstParty: true, listingComplete, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: qualified.length,
    indiaFacetCount: listingComplete ? 0 : null, verifiedAt: new Date().toISOString(),
    reason: listingComplete ? 'Complete Elation Health board with explicit foreign worksite scopes.'
      : 'Country scope remains unverified for ' + unresolved.length + ' of ' + qualified.length + ' Elation Health roles.' })
}
