import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { runPairedWorkableRoster } from '../../scraper-support/native-sources/publicWorkableSources/pairedWorkableRoster.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const source = 'huggingface'
const homepage = 'https://huggingface.co/'
const profile = {
  ...PUBLIC_WORKABLE_PROFILES.find(item => item.source === source),
  careers: homepage,
  markdownURL: 'https://apply.workable.com/huggingface/jobs.md',
  reviewPosting: reviewHuggingFacePosting,
}

function verifyEmployer(html, check) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const { titles } = activeHead(html)
  const board = publicURLs(profile).board
  check(titles.length === 1 && /^Hugging Face\b/.test(titles[0]) && !doc.nodes(node => node.tag === 'base').length
    && doc.nodes(node => node.tag === 'a' && node.attrs.href === board && doc.text(node) === 'Careers').length > 0,
  'The Hugging Face homepage no longer declares its Workable board.')
}

const publishedRegions = {
  'US Remote': { region: 'United States', countryCode: 'US', label: 'United States (Remote)' },
  'EMEA Remote': { region: 'EMEA', countryCode: 'FR', label: 'France (Remote)' },
}

export function reviewHuggingFacePosting({ detail, row, scope, description, check }) {
  if (detail.title === 'Wild Card' && /\b(?:don't|don’t|do not) see the perfect job position, just apply\b/i.test(description)) {
    return { recordKind: 'general-application', countries: [] }
  }

  const suffix = detail.title.match(/ - (US Remote|EMEA Remote)$/)?.[1]
  if (!suffix) return null
  const market = publishedRegions[suffix]
  check(!scope.countries.includes('India'), 'The published hiring region disagrees with an India worksite.')
  if (!scope.unresolved) return null

  // Workable can hide the city/country on a role page. Use the employer's
  // public hiring region in the posting title, corroborated by the Markdown
  // roster. This classifies the region without promoting a hidden worksite.
  const projected = row.variants.flatMap(variant => variant.locations ?? [])
  const expected = place => place?.hidden === true && place.countryCode === market.countryCode
    && !place.city && !place.region
  const ownsPublishedRegion = detail.remote === true && detail.workplace === 'remote'
    && row.peer.location === market.label && Array.isArray(detail.locations) && detail.locations.length === 1 && detail.locations.every(expected)
    && projected.length > 0 && projected.every(expected)
  check(ownsPublishedRegion, 'The hidden native location cannot be resolved from the public hiring region.')
  return { countries: [], hiringRegion: market.region }
}

export async function runCurrentBoard(options = {}) {
  const jobs = await runPairedWorkableRoster(profile, verifyEmployer, options)
  const { configuredPublicCount, observations } = jobs.nativeCollectionEvidence
  const general = observations.filter(role => role.recordKind === 'general-application').length
  attachSourceObservationEvidence(jobs, {
    source, recordKind: general ? 'mixed' : 'vacancy-rows', observedRecordCount: configuredPublicCount,
    observedVacancyCount: configuredPublicCount - general, sourceScopeComplete: false,
  })
  return jobs
}
