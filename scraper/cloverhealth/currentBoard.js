import { collectCurrentHostedBoard, hostedBoardGap } from '../../scraper-support/native-sources/declaredGreenhouse/currentHostedBoard.js'
import { greenhouseCountryLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS = 'https://www.cloverhealth.com/about-us/careers'
export const LOCALIZED_OPENINGS = 'https://www.cloverhealth.com/en/about-us/current-openings'
export const OPENINGS = 'https://www.cloverhealth.com/about-us/current-openings'
export const EMBED = 'https://boards.greenhouse.io/embed/job_board/js?for=cloverhealth'
export const BOARD = 'https://job-boards.greenhouse.io/embed/job_board?for=cloverhealth'
export const FEED = 'https://boards-api.greenhouse.io/v1/boards/cloverhealth/jobs?content=true'
export const roleUrl = id => `https://job-boards.greenhouse.io/cloverhealth/jobs/${id}`
const company = 'Clover Health'

const remoteOrField = new Map([
  ['Remote - USA', 'US'], ['Field - USA', 'US'], ['Field - New Jersey', 'US'], ['Field - Georgia', 'US'], ['Remote - Canada', 'CA'],
])
const reviewedOffices = new Map([
  [334692, { name: 'NYC', location: 'New York, New York, United States' }],
  [57120, { name: 'Remote - USA', location: null }],
  [299301, { name: 'Houston', location: 'Houston, Texas, United States' }],
  [84832, { name: 'Field - New Jersey', location: null }],
  [61839, { name: 'All locations', location: null }],
  [84651, { name: 'Field - USA', location: null }],
  [84659, { name: 'Field - Georgia', location: null }],
  [26712, { name: 'Field - Texas', location: 'Texas, United States' }],
  [84653, { name: 'Remote - Canada', location: null }],
])

const confirmHostedRole = record => record.location?.name === 'Field - Georgia'
  || (Array.isArray(record.offices) && record.offices.some(office => office?.id === 61839))
const profile = { company, careers: OPENINGS, embed: EMBED, board: BOARD, feed: FEED, roleUrl, confirmHostedRole,
  employerTitle: 'Current Openings | Clover Health', employerHeading: 'Current Openings',
  boardTitle: 'Jobs at Clover Health', boardHeading: 'Current Openings',
  entry: { url: CAREERS, title: 'Careers | Clover Health', declared: LOCALIZED_OPENINGS, linkText: 'Open positions' },
}

function worksite({ card, record }, corroborated) {
  if (hasUnhandledGreenhouseGeography(record) || greenhouseCountryLabels(record).length
    || !Array.isArray(record.offices) || !record.offices.length) return null
  if (record.offices.some(office => {
    const reviewed = reviewedOffices.get(office?.id)
    return !reviewed || office.name !== reviewed.name || office.location !== reviewed.location
  })) return null
  const needsHosted = confirmHostedRole(record)
  if (needsHosted && !corroborated.has(card.id)) return null
  const explicit = card.location.split(';').every(place => /^[\p{L}][\p{L} .'-]*,\s*(?:[\p{L}][\p{L} .'-]*,\s*)?United States$/u.test(place.trim()))
  const country = remoteOrField.get(card.location) || (explicit ? 'US' : null)
  return country ? { country, method: needsHosted ? 'current-native-and-hosted-post-worksite' : 'matching-native-and-rendered-worksite' } : null
}

export async function runCloverBoard(provider, options = {}) {
  const { roles, payload, corroborated, pagesFetched, signal } = await collectCurrentHostedBoard(profile, options)
  const qualified = [], prospectIds = []
  for (const item of roles) {
    if (isGreenhouseProspectPost(item.record)) prospectIds.push(item.card.id)
    else qualified.push({ ...item.card, worksite: worksite(item, corroborated) })
  }
  const jobs = await createPublishingGapAtsScraper({ ...provider, atsPlatform: 'greenhouse', boardToken: 'cloverhealth' }).run({
    signal, fetchJson: async url => {
      if (url !== FEED) throw hostedBoardGap(company, 'The native extractor requested an undeclared route')
      return payload
    },
  })
  const unresolved = qualified.filter(record => !record.worksite)
  const listingComplete = !unresolved.length
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence,
    source: provider.source, configuredPostCount: roles.length, qualified, prospectIds, corroborated: [...corroborated],
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: listingComplete ? 'complete-inventory' : 'coverage-gap', surface: BOARD,
    firstParty: true, listingComplete, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: roles.length,
    indiaFacetCount: listingComplete ? 0 : null, verifiedAt: new Date().toISOString(),
    reason: listingComplete ? 'Matched Clover Health’s current declared board and native jobs with verified foreign worksites.'
      : `Country scope remains unverified for ${unresolved.length} of ${qualified.length} Clover Health vacancies.` })
}
