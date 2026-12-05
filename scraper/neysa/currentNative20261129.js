import { createHash } from 'node:crypto'
import { readNativeDocument, decodeNativeEntities, activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { NEYSA_CATALOG } from './catalog.js'

const BOARD = NEYSA_CATALOG.officialJobOpeningsUrl
const ORIGIN = new URL(BOARD).origin
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim() || null
const title = value => text(value)?.replace(/[\u2013\u2014\u2212]/g, '-') || null
const titleKey = value => text(value)?.replace(/[-\u2013\u2014\u2212]/g, ' ').replace(/\s+/g, ' ').toLowerCase() || null
const raw = (html, node) => node ? html.slice(node.sourceStart, node.sourceEnd ?? node.sourceOpenEnd) : null
const closed = node => Number.isInteger(node?.sourceCloseStart) && Number.isInteger(node?.sourceEnd)
const unique = values => [...new Set(values.filter(Boolean))]

const lines = node => {
  const render = value => {
    if (typeof value === 'string') return value.replace(/[\t\n\f\r ]+/g, ' ')
    if (value.inert || ['script', 'style', 'a', 'button', 'form'].includes(value.tag)) return ''
    if (value.tag === 'br') return '\n'
    const content = value.children.map(render).join('')
    return ['div', 'p', 'li', 'section', 'h1', 'h2', 'h3', 'h4'].includes(value.tag) ? '\n' + content + '\n' : content
  }
  return render(node).split('\n').map(value => text(decodeNativeEntities(value))).filter(Boolean)
}
const labeled = (values, label) => {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return unique(values.filter(value => new RegExp('^' + escaped + '\\s*:', 'i').test(value))
    .map(value => text(value.replace(new RegExp('^' + escaped + '\\s*:\\s*', 'i'), ''))))
}
const single = values => values.length === 1 ? values[0] : null
const experience = value => {
  const normalized = title(value)
  return normalized?.replace(/\b(\d+)\s*(?:to|-)\s*(\d+)\s*(?:years?|yrs?)\b/i, '$1-$2 years') || null
}

export const isCurrentNeysaDetailURL = value => {
  try {
    const url = new URL(value), id = url.searchParams.get('job_id')
    return /^\d+$/.test(id || '') && url.href === BOARD + '?job_id=' + id
  } catch { return false }
}
const nativeURL = value => {
  try {
    const url = new URL(value, BOARD)
    if (url.origin !== ORIGIN || url.username || url.password || url.hash) return null
    if (isCurrentNeysaDetailURL(url.href)) return url.href
    return !url.search && /^\/careers\/job-openings\/[a-z0-9-]+\/$/i.test(url.pathname) ? url.href : null
  } catch { return null }
}
const identity = value => {
  const url = new URL(value)
  return url.searchParams.get('job_id') || url.pathname.split('/').filter(Boolean).at(-1)
}

export const readNeysaListings = value => {
  const html = String(value ?? ''), doc = readNativeDocument(html, { sourceRanges: true })
  const sections = doc.nodes(node => doc.hasClass(node, 'job-section') && closed(node))
  const cards = doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'job-card'))
    .filter(card => sections.some(section => section.sourceStart < card.sourceStart && section.sourceEnd > card.sourceEnd)), seen = new Set()
  const headings = doc.nodes(node => node.tag === 'h2' && (doc.hasClass(node, 'department-title') || doc.hasClass(node, 'test')))
  return cards.map(card => {
    if (!closed(card)) throw Error('Neysa unbounded native card requires review')
    const titles = doc.nodes(node => node.tag === 'h3' && doc.hasClass(node, 'job-title'), card)
    const links = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'job-btn') && doc.text(node) === 'Job Details', card)
    const urls = unique(links.map(node => nativeURL(node.attrs.href)))
    if (titles.length !== 1 || !links.length || urls.length !== 1 || links.some(node => !nativeURL(node.attrs.href))) {
      throw Error('Neysa ambiguous declared native card identity requires review')
    }
    const detailUrl = urls[0], jobId = identity(detailUrl)
    if (seen.has(jobId)) throw Error('Neysa duplicate native publication identity requires review')
    seen.add(jobId)
    const nativeLines = lines(card), locations = labeled(nativeLines, 'Location')
    const section = sections.filter(section => section.sourceStart < card.sourceStart && section.sourceEnd > card.sourceEnd)
      .sort((left, right) => left.sourceEnd - left.sourceStart - (right.sourceEnd - right.sourceStart))[0]
    const heading = headings.filter(node => node.sourceStart > section.sourceStart && node.sourceStart < card.sourceStart).at(-1)
    return { title: title(doc.text(titles[0])), department: heading ? doc.text(heading) : null,
      experienceRequired: experience(single(labeled(nativeLines, 'Minimum Experience'))), location: single(locations), city: null,
      detailUrl, sourceUrl: detailUrl, applyUrl: null, jobId, requisitionId: null,
      sourceNativeTitle: doc.text(titles[0]), sourceNativeListingLocation: single(locations), sourceNativeCardHtml: raw(html, card) }
  })
}

const locationLabel = value => text(value)?.replace(/\s*\((?:on[ -]?site|remote|hybrid)\)\s*/gi, '').trim() || null
const locationKey = value => locationLabel(value)?.split(',')[0].trim().toLowerCase() || null
const explicitIndia = value => /(?:^|,)\s*India\s*(?:\((?:on[ -]?site|remote|hybrid)\))?$/i.test(value)
const flatten = value => !value || typeof value !== 'object' ? [] : [value, ...Object.values(value).flatMap(child =>
  Array.isArray(child) ? child.flatMap(flatten) : child && typeof child === 'object' ? flatten(child) : [])]

export const readNeysaDetail = (value, listing = {}) => {
  const html = String(value ?? ''), doc = readNativeDocument(html, { sourceRanges: true })
  const containers = doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'na-jd'))
  const verifiedContainer = containers.length === 1 && closed(containers[0])
  const scope = verifiedContainer ? containers[0] : doc.nodes(node => node.tag === 'root')[0]
  const titles = doc.nodes(node => node.tag === 'h1' && doc.hasClass(node, 'job-title'), scope)
  const descriptionNodes = doc.nodes(node => doc.hasClass(node, 'job-description'), scope)
  const description = descriptionNodes.length === 1 && closed(descriptionNodes[0]) ? descriptionNodes[0] : null
  const descriptionLines = description ? lines(description) : []
  const descriptionLocations = unique(['Location', 'Work Location', 'Base Location'].flatMap(label => labeled(descriptionLines, label)))
  const detailItems = doc.nodes(node => doc.hasClass(node, 'detail-item'), scope).map(node => {
    const labels = doc.nodes(child => doc.hasClass(child, 'label'), node), values = doc.nodes(child => doc.hasClass(child, 'value'), node)
    return { label: labels.length === 1 ? doc.text(labels[0]) : null, value: values.length === 1 ? doc.text(values[0]) : null, html: raw(html, node) }
  })
  const field = name => single(unique(detailItems.filter(item => item.label?.toLowerCase() === name.toLowerCase()).map(item => item.value)))
  const detailLocation = field('Location'), listingLocation = listing.sourceNativeListingLocation ?? listing.location ?? null
  const allLocations = unique([listingLocation, detailLocation, ...descriptionLocations]), keys = unique(allLocations.map(locationKey))
  const countryEvidence = unique([detailLocation, ...descriptionLocations].filter(value => value && explicitIndia(value)))
  const countryLabelConflict = countryEvidence.length > 0 && allLocations.some(value => {
    const label = locationLabel(value)
    return label && !explicitIndia(label) && label.toLowerCase() !== locationKey(value)
  })
  const locationConflict = keys.length > 1 || countryLabelConflict
  const nativeTitle = titles.length === 1 ? doc.text(titles[0]) : null
  const fallbackTitle = activeHead(html).metas.find(meta => meta.property === 'og:title')?.content
  const meaningfulFallback = fallbackTitle && !/^(?:Job Openings?|Build a Career at Neysa)$/i.test(fallbackTitle) ? fallbackTitle : null
  const nativeName = nativeTitle || meaningfulFallback || listing.sourceNativeTitle || listing.title || null
  const titleConflict = Boolean(nativeTitle && listing.sourceNativeTitle && titleKey(nativeTitle) !== titleKey(listing.sourceNativeTitle))
  let schemaUnreviewed = false, pagePublished = null
  for (const node of doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')) {
    try {
      const objects = flatten(JSON.parse(node.raw))
      if (objects.some(object => [object['@type']].flat().includes('JobPosting'))) schemaUnreviewed = true
      pagePublished ||= objects.find(object => object['@type'] === 'WebPage' && typeof object.datePublished === 'string')?.datePublished || null
    } catch { schemaUnreviewed = true }
  }
  const cardBound = typeof listing.sourceNativeCardHtml === 'string' && Boolean(listingLocation)
    && titleKey(nativeTitle) === titleKey(listing.sourceNativeTitle)
  const country = verifiedContainer && nativeTitle && cardBound && !titleConflict && !locationConflict
    && !schemaUnreviewed && countryEvidence.length ? 'India' : null
  const targets = unique(doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'apply-btn') && doc.text(node) === 'Apply Now', scope)
    .map(node => node.attrs.href))
  const jobId = listing.jobId || (nativeURL(listing.detailUrl || listing.sourceUrl) ? identity(listing.detailUrl || listing.sourceUrl) : null)
  const expectedApply = /^\d+$/.test(jobId || '') ? 'https://careers.kula.ai/neysa/' + jobId : null
  const applyUrl = expectedApply && targets.length === 1 && targets[0] === expectedApply ? expectedApply : null
  const criteriaLines = descriptionLines[0] === 'Job Description' ? descriptionLines.slice(1) : descriptionLines
  const jobDescription = title(criteriaLines.join(' '))
  const experienceLines = labeled(descriptionLines, 'Experience')
  return { title: title(nativeName), company: NEYSA_CATALOG.companyName, department: field('Department') || listing.department || null,
    location: detailLocation || listingLocation, city: null, country, jobId, requisitionId: null,
    sourceUrl: listing.detailUrl || listing.sourceUrl || null, applyUrl, employmentType: field('Type'),
    experienceRequired: experience(single(experienceLines)) || listing.experienceRequired || null,
    minimumQualification: field('Minimum Qualifications'), preferredQualification: null, requiredSkills: [], postingDate: null,
    closingDate: null, jobDescription, sourceDescription: null,
    remoteStatus: /\bhybrid\b/i.test(detailLocation || '') ? 'Hybrid' : /\bremote\b/i.test(detailLocation || '') ? 'Remote'
      : /\bon[ -]?site\b/i.test(detailLocation || '') ? 'On-site' : null,
    sourceNativeTitle: nativeName, sourceNativeListingTitle: listing.sourceNativeTitle || listing.title || null,
    sourceNativeListingLocation: listingLocation, sourceNativeDetailLocation: detailLocation,
    sourceNativeDescriptionLocations: descriptionLocations, sourceNativeCountryEvidence: countryEvidence,
    sourceNativeDetailItems: detailItems, sourceNativeDescriptionHtml: raw(html, description),
    sourceNativeDetailsText: description ? doc.text(description) : null, sourceNativeRoleHtml: verifiedContainer ? raw(html, scope) : null,
    sourceNativeApplyTargets: targets, sourceNativePagePublished: pagePublished,
    sourceNativePageSHA256: createHash('sha256').update(html).digest('hex'), sourceNativeJobPostingSchemaUnreviewed: schemaUnreviewed,
    sourceRoleContainerVerified: verifiedContainer, sourceTitleConflict: titleConflict, sourceLocationConflict: locationConflict,
    sourceNativeApplicationTargetBoundToPublication: Boolean(applyUrl), sourceApplicationIdentityUnresolved: true,
    sourceCountryScopeUnresolved: country === null, sourceCompanyScopeUnresolved: true, sourceCompanyLegalEntityUnresolved: true,
    sourceStableVacancyIdentityUnresolved: true, sourceCriterionVisibilityUnresolved: true, sourceDetailComplete: false,
    sourceDetailFailureKind: 'native-observation-scope-unqualified', sourceScopeComplete: false, sourceListingComplete: false,
    lifecycleCleanupAllowed: false }
}
