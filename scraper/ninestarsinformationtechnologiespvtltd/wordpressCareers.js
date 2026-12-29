import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'ninestarsinformationtechnologiespvtltd'
const COMPANY = 'Ninestars Information Technologies Pvt Ltd'
const HOMEPAGE = 'https://www.ninestarsglobal.com/'
export const WORDPRESS_CAREERS_URL = new URL('career/', HOMEPAGE).href
const POSTINGS = WORDPRESS_CAREERS_URL + '#open-positions'
const THEME_CLIENT = new URL('wp-content/themes/ninestars-v9/assets/js/app.js?ver=1.0.25', HOMEPAGE).href
const LEGAL_NAME = 'Ninestars Information Technologies Private Limited'
const INDIA_LOCATION = /^Bengaluru(?:, (?:Karnataka, )?India)?$/
const META_SEPARATOR = /\s+[·•–—\uFFFD]\s+/u

function matchesPublisher(html, document, url, title) {
  const head = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const clients = document.nodes(node => node.tag === 'script' && node.attrs.src === THEME_CLIENT
    && !Object.hasOwn(node.attrs, 'nomodule') && !node.attrs.type)
  return head.titles.length === 1 && head.titles[0] === title
    && canonical.length > 0 && canonical.every(node => node.attrs.href === url)
    && head.metas.some(meta => meta.property === 'og:url' && meta.content === url)
    && clients.length === 1
    && document.nodes(node => node.tag === 'footer').some(footer => document.nodes(node => node.tag === 'p'
      && document.text(node) === LEGAL_NAME, footer).length === 1)
}

export function hasCurrentWordPressHomepage(html) {
  const document = readNativeDocument(html)
  const title = 'Ninestars | AI-Powered Automation for Life Sciences and Enterprise'
  if (!matchesPublisher(html, document, HOMEPAGE, title)) return false
  const links = document.nodes(node => node.tag === 'a' && document.text(node) === 'Career' && node.attrs.href)
  return links.length > 0 && links.every(node => node.attrs.href === WORDPRESS_CAREERS_URL)
}

const requireReview = (ok, detail) => {
  if (!ok) throw firstPartyFailure(SOURCE, detail)
}

function readRole(section, card) {
  const titles = section.nodes(node => node.tag === 'h3', card)
  const captions = card.children.filter(node => typeof node !== 'string' && !node.inert && node.tag === 'p')
  const toggles = section.nodes(node => node.tag === 'button' && Object.hasOwn(node.attrs, 'data-toggle-job'), card)
  const details = section.nodes(node => node.tag === 'div' && Object.hasOwn(node.attrs, 'data-job-details'), card)
  const apply = section.nodes(node => node.tag === 'button' && Object.hasOwn(node.attrs, 'data-apply'), card)
  requireReview(titles.length === 1 && captions.length === 1 && toggles.length === 1 && details.length === 1
    && toggles[0].attrs.type === 'button' && section.text(toggles[0]) === 'View details'
    && apply.length === 1 && apply[0].attrs.type === 'button', 'WordPress vacancy card or its criteria disclosure changed')
  const title = section.text(titles[0])
  const [location, experience, employment, extra] = section.text(captions[0]).split(META_SEPARATOR)
  const id = apply[0].attrs['data-job-id']
  requireReview(title && location && experience && employment && !extra && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)
    && apply[0].attrs['data-job-title'] === title && apply[0].attrs['data-job-location'] === location,
  'WordPress vacancy title, location or publication ID conflicts with the displayed card')

  const parts = details[0].children.filter(node => typeof node !== 'string' && !node.inert)
    .map(group => section.nodes(node => ['p', 'li', 'h4'].includes(node.tag), group).map(section.text).filter(Boolean))
  requireReview(parts.length > 0 && parts.every(part => part.length > 0), 'WordPress vacancy criteria are unavailable')
  return { id, title, location, experience, employment, parts }
}

function readCareerPage(html) {
  const document = readNativeDocument(html)
  requireReview(matchesPublisher(html, document, WORDPRESS_CAREERS_URL, 'Career | Ninestars'),
    'WordPress careers publisher title, canonical or legal employer identity changed')
  const main = document.nodes(node => node.tag === 'main')
  requireReview(main.length === 1, 'WordPress careers main content changed')
  const sections = document.nodes(node => node.tag === 'section' && node.attrs.id === 'open-positions', main[0])
  requireReview(sections.length === 1 && document.nodes(node => node.tag === 'h2'
    && document.text(node) === 'Open Positions', sections[0]).length === 1, 'WordPress Open Positions section changed')

  const isCard = node => node.tag === 'article' && Object.hasOwn(node.attrs, 'data-job')
  const hiddenCards = new Set(document.nodes(node => document.hasClass(node, 'hidden'), sections[0])
    .flatMap(node => document.nodes(isCard, node)))
  const cards = document.nodes(isCard, sections[0]).filter(node => !hiddenCards.has(node))
  const roles = cards.map(card => readRole(document, card))
  requireReview(new Set(roles.map(role => role.id)).size === roles.length, 'WordPress careers contains duplicate vacancy IDs')
  return roles
}

function toJob(role, timestamp) {
  const section = label => role.parts.filter(part => part[0] === label).flatMap(part => part.slice(1))
  const education = section('Education')
  const preferred = [...education.filter(text => /\bpreferred\b/i.test(text)), ...section('Preferred')]
  const required = education.filter(text => !/\bpreferred\b/i.test(text))
  const jobId = `${SOURCE}-${role.id}`
  return normalizeScrapedJob({ source: SOURCE, title: role.title, company: COMPANY,
    country: 'India', city: 'Bengaluru', location: 'Bengaluru, India', sourceLocationLabel: role.location,
    jobId, requisitionId: jobId, sourceUrl: POSTINGS, applyUrl: WORDPRESS_CAREERS_URL, applicationUrlIsGeneric: true,
    companyCareerPage: WORDPRESS_CAREERS_URL, companyDomain: 'ninestarsglobal.com', atsPlatform: 'official-company-careers',
    scrapedAt: timestamp, experienceRequired: role.experience, sourceExperienceRequired: role.experience,
    experienceRequiredProvenance: 'source', employmentType: role.employment, employmentTypeProvenance: 'source',
    requiredSkills: section('Skills').flatMap(text => text.split(',').map(skill => skill.trim()).filter(Boolean)),
    minimumQualification: required.join('\n') || null, preferredQualification: preferred.join('\n') || null,
    jobDescription: role.parts.map(part => part.join('\n')).join('\n\n'), sourceScopeComplete: false,
    sourceListingComplete: false, lifecycleCleanupAllowed: false,
  }, { companyName: COMPANY, companyCareerPage: WORDPRESS_CAREERS_URL, countryFilter: 'India' })
}

const listingSignature = roles => JSON.stringify([...roles].sort((left, right) => left.id.localeCompare(right.id)))

export async function collectWordPressRoles(readPage, timestamp) {
  const opening = readCareerPage(await readPage(WORDPRESS_CAREERS_URL))
  const closing = readCareerPage(await readPage(WORDPRESS_CAREERS_URL))
  requireReview(listingSignature(opening) === listingSignature(closing), 'WordPress vacancy cards changed between opening and closing')
  const jobs = opening.filter(role => INDIA_LOCATION.test(role.location)).map(role => toJob(role, timestamp))
  const held = opening.filter(role => !INDIA_LOCATION.test(role.location))
    .map(role => ({ id: role.id, location: role.location, reason: 'Unqualified worksite geography' }))
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, observedListingCount: opening.length, qualifiedIndiaJobs: jobs.length, heldNativeRecords: held,
    finalNativeInventoryMatch: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: WORDPRESS_CAREERS_URL,
    firstParty: true, pagesFetched: 3, listingComplete: false, lifecycleCleanupAllowed: false, verifiedAt: timestamp,
    reason: jobs.length ? 'paired-wordpress-role-cards-and-authored-criteria;company-wide-coverage-unverified'
      : 'no-qualifying-india-role-in-paired-wordpress-reads;company-wide-coverage-unverified' })
}
