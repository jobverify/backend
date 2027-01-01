import { createHash } from 'node:crypto'

import { activeHead, activeIframeSources, decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { recruitmentJobPostings } from '../../scraper-support/utils/verifiedRecruitment.js'
import catalog from './catalog.js'

const CAREERS = catalog.companyCareerPage
const BOARD = catalog.jobsBoardUrl
const FEED = catalog.jobsFeedUrl
const BOOTSTRAP = 'https://s3.amazonaws.com/files.freshteam.com/production/100049/attachments/5001001550/original/5000035227_widget.js?1635385485'
const RENDERER = 'https://assets1.freshteam.com/assets/job_widget.js'
const reviewedBootstrap = '82def0ddd1f9229f2d03371576dcb1f0d89830f19069ec04715f4a2d1a17250e'
const reviewedRenderer = '28890ffe00c3ef3f51cd40bcdc6bc3b00d6d680db6e19e93a8cc46ac09700980'
const clientHash = text => createHash('sha256').update(text).digest('hex')
const tidy = value => String(value ?? '').trim().replace(/\s+/g, ' ')
const publicId = /^[A-Za-z0-9]{12}$/
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function requireSource(value, reason) {
  if (!value) throw new Error('Basepair Freshteam inventory: ' + reason)
}

function only(nodes, label) {
  requireSource(nodes.length === 1, 'expected one ' + label)
  return nodes[0]
}

function requirePublisher(html) {
  const doc = readNativeDocument(html)
  const canonical = only(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'careers canonical')
  requireSource(canonical.attrs.href === CAREERS && activeHead(html).titles[0] === 'Careers - Basepair'
    && doc.nodes(node => node.tag === 'a' && node.attrs.href === 'mailto:careers@basepairtech.com').length
    && doc.nodes(node => node.attrs.id === 'freshteam-widget').length === 1, 'employer careers identity changed')
  requireSource(doc.nodes(node => node.tag === 'script' && node.attrs.src === BOOTSTRAP).length === 1,
    'active employer Freshteam widget handoff changed')
  requireSource(activeIframeSources(html).length === 0, 'additional embedded hiring surface')
}

function reconcileRoster(packet, html) {
  requireSource(Array.isArray(packet?.jobs) && Array.isArray(packet.branches)
    && Array.isArray(packet.job_roles) && packet.jobs.length <= 75, 'unrecognized widget roster')
  const doc = readNativeDocument(html)
  const list = only(doc.nodes(node => node.attrs['data-portal-id'] === 'jobs_list'), 'portal job list')
  const links = doc.nodes(node => node.tag === 'a' && Object.hasOwn(node.attrs, 'data-portal-title'), list)
  const cards = new Map()
  for (const link of links) {
    const path = link.attrs.href || ''
    const match = /^\/jobs\/([A-Za-z0-9]{12})\/[a-z0-9-]+$/.exec(path)
    requireSource(match && !cards.has(match[1]), 'unrecognized or duplicate portal posting link')
    cards.set(match[1], { ...link.attrs, url: new URL(path, BOARD).href })
  }
  requireSource(cards.size === packet.jobs.length && new Set(packet.jobs.map(job => job?.unique_id)).size === cards.size
    && new Set(packet.jobs.map(job => job?.id)).size === cards.size, 'widget and portal posting counts disagree')
  return packet.jobs.map(job => {
    const ref = job.unique_id
    const card = cards.get(ref)
    const branch = only(packet.branches.filter(value => value.id === job.branch_id), 'native posting branch')
    requireSource(card && publicId.test(ref) && Number.isSafeInteger(job.id) && job.id > 0
      && job.deleted === false && job.status === 2 && job.show_position_in_portal !== false
      && tidy(job.title) && card['data-portal-title'] === job.title.toLowerCase().replace(/\s/g, '')
      && card['data-portal-job-type'] === String(job.job_type) && card['data-portal-location'] === branch.location
      && card['data-portal-remote-location'] === String(job.remote), 'widget and portal posting identity disagree')
    const landing = new URL(CAREERS)
    landing.searchParams.set('jobId', ref)
    requireSource(job.url === landing.href && branch.account_id === 100049, 'widget employer identity changed')
    return { job, branch, card }
  }).sort((a, b) => a.job.unique_id.localeCompare(b.job.unique_id))
}

function publishedAt(value) {
  const parts = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/.exec(value)
  const literal = parts && parts[1] + 'T' + parts[2] + '.000Z'
  const date = new Date(literal || '')
  requireSource(!Number.isNaN(+date) && date.toISOString() === literal, 'invalid selected posting date')
  return literal
}

export function reconcileBasepairRole({ job, branch, card }, html) {
  const doc = readNativeDocument(html)
  const header = only(doc.nodes(node => node.attrs.id === 'job-details-header'), 'posting header')
  const content = only(doc.nodes(node => doc.hasClass(node, 'job-details-content')), 'posting body')
  const heading = only(doc.nodes(node => node.tag === 'h1', header), 'posting title')
  const schema = only(recruitmentJobPostings(doc), 'posting schema')
  const schemaUrl = new URL(schema.url)
  const idPath = '/jobs/' + job.unique_id + '/'
  requireSource(doc.text(heading) === job.title && schema.title === job.title && schema.hiringOrganization?.name === catalog.companyName
    && schemaUrl.origin === new URL(BOARD).origin && !schemaUrl.username && !schemaUrl.password
    && !schemaUrl.search && !schemaUrl.hash && schemaUrl.pathname.startsWith(idPath)
    && decodeURIComponent(schemaUrl.pathname.slice(idPath.length)) === job.title, 'selected posting identity disagrees')
  const country = tidy(schema.jobLocation?.address?.addressCountry)
  requireSource(job.remote === true && schema.remote === 'true' && branch.name === 'Default - Head office'
    && country && branch.location.endsWith(', ' + country), 'selected workplace or branch disagrees')
  const headerText = doc.text(header)
  const preferred = tidy(headerText.match(/Preferable Location\(s\):\s*(.*?)\s+Work Type:/)?.[1])
  requireSource(tidy(job.preferred_remote_job_locations) === preferred
    && (preferred || /\bRemote Work Type:/.test(headerText)), 'selected remote preferences disagree')
  const widgetDescription = extractActiveDescription(job.description)
  const schemaDescription = extractActiveDescription(decodeNativeEntities(schema.description))
  requireSource(widgetDescription?.length >= 80 && widgetDescription === schemaDescription
    && doc.text(content).startsWith(widgetDescription + ' Submit Your Application'), 'selected posting description disagrees')
  const apply = only(doc.nodes(node => node.tag === 'a' && node.attrs.href === '#applicant-form'
    && doc.text(node) === 'Apply Now', header), 'posting application link')
  const application = only(doc.nodes(node => node.attrs.id === apply.attrs.href.slice(1)), 'posting application target')
  const form = only(doc.nodes(node => node.tag === 'form', application), 'posting application form')
  requireSource(form.attrs.method?.toLowerCase() === 'post' && form.attrs.action === idPath + 'applicants',
    'selected posting application identity disagrees')
  requireSource(job.job_type === 2 && schema.employmentType === 'FULL_TIME'
    && /Work Type: Full Time\b/.test(headerText) && job.closing_date == null, 'unreviewed posting work type or closing date')
  const postingDate = publishedAt(schema.datePosted)
  const workspaces = preferred ? preferred.split('|').map(tidy) : []
  const locations = workspaces.filter(location => /\S,\s*India$/i.test(location))
    .map(location => ({ city: location.replace(/,\s*India$/i, '').trim(), location, country: 'India' }))
  return {
    nativeRole: { id: job.unique_id, title: job.title, postingDate, postedOn: schema.datePosted,
      defaultBranchCountry: branch.country_code, preferredRemoteWorksites: workspaces },
    job: locations.length ? {
      source: catalog.source, company: catalog.companyName, title: job.title, jobId: job.unique_id,
      sourceNativePostingId: String(job.id), country: 'India', location: locations[0].location, city: locations[0].city, locations,
      sourceCountryEvidence: 'freshteam-native-and-published-preferred-remote-worksites',
      sourceNativePreferredRemoteWorksites: workspaces, sourceNativeDefaultBranchCountry: branch.country_code,
      remoteStatus: 'Remote', employmentType: 'Full-time',
      sourceUrl: card.url, applyUrl: card.url + apply.attrs.href, link: card.url + apply.attrs.href,
      sourceDescription: widgetDescription, jobDescription: widgetDescription,
      postingDate, sourceNativePostedAt: schema.datePosted, sourcePostingDateIsExact: true,
      sourceNativeCreatedAt: job.created_at, sourceDetailComplete: true, sourceListingComplete: false,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    } : null,
  }
}

export async function collectBasepairCurrentJobs({ fetchImpl, signal, fetchText, fetchJson } = {}) {
  requireSource(!fetchText && !fetchJson, 'fetchImpl must provide original public response metadata')
  const allowed = new Set([CAREERS, BOARD, FEED, BOOTSTRAP, RENDERER])
  const reader = createBoundedPublicCareerTransport({
    source: catalog.source, allowedURL: (url, method) => method === 'GET' && allowed.has(url),
    fetchImpl, signal, timeoutMs: 75000, plainTextScriptURL: BOOTSTRAP,
  })
  try {
    requirePublisher(await reader.fetchText(CAREERS))
    requireSource(clientHash(await reader.fetchScript(BOOTSTRAP)) === reviewedBootstrap, 'unreviewed employer widget bootstrap')
    requireSource(clientHash(await reader.fetchScript(RENDERER)) === reviewedRenderer, 'unreviewed public widget renderer')
    const readRoster = async () => reconcileRoster(await reader.fetchJson(FEED), await reader.fetchText(BOARD))
    const opening = await readRoster()
    const results = []
    for (const row of opening) {
      allowed.add(row.card.url)
      results.push(reconcileBasepairRole(row, await reader.fetchText(row.card.url)))
    }
    const closing = await readRoster()
    requirePublisher(await reader.fetchText(CAREERS))
    requireSource(same(opening, closing), 'widget or portal roster changed during collection')

    const verifiedAt = new Date().toISOString()
    const unresolved = results.filter(result => !result.job).map(result => result.nativeRole.id)
    const jobs = results.flatMap(({ job }) => job ? [{ ...job, scrapedAt: verifiedAt }] : [])
    attachSourceObservationEvidence(jobs, {
      source: catalog.source, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
      observedVacancyCount: opening.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...jobs.nativeCollectionEvidence, verifiedIndiaRoles: jobs.length, unresolvedWorksiteJobIds: unresolved,
      postings: results.map(result => result.nativeRole), lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: BOARD, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      reportedTotal: opening.length, indiaFacetCount: null, pagesFetched: 2, verifiedAt,
      reason: unresolved.length ? 'unresolved-remote-worksites:' + unresolved.join(',') : 'complete-company-worksite-scope-unverified',
    })
  } finally {
    reader.close()
  }
}
