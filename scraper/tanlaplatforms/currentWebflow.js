import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, activeScripts, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { TANLA_PLATFORMS_CATALOG as provider } from './catalog.js'

const { source, companyName, homepageUrl, companyCareerPage, officialJobsHandoffUrl, countryFilter } = provider
const rolePath = /^\/job-info\/([a-z0-9-]+)$/
const roleSections = ['Job Role', "What you'll be responsible for?", 'Qualification and other skills', "What you'd have?", 'Why join us?']
const accessTitle = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const normalize = text => text.replace(/\u200b|\u200d|\ufeff/g, '').replace(/\s+/g, ' ').trim()
const formPrefill = "document.addEventListener('DOMContentLoaded',function(){var t=document.getElementById('job-title'),d=document.getElementById('department-title'),fd=document.getElementById('designation-field'),fp=document.getElementById('department-field');if(t&&fd){fd.value=t.textContent.trim();fd.readOnly=true;}if(d&&fp){fp.value=d.textContent.trim();fp.readOnly=true;}});"

function roleId(url) {
  if (!URL.canParse(url)) return null
  const parsed = new URL(url)
  if (parsed.origin !== new URL(homepageUrl).origin || parsed.username || parsed.password || parsed.search || parsed.hash) return null
  return parsed.pathname.match(rolePath)?.[1] ?? null
}

function exactDocument(html, title, url, knownPriorTitle = null) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || ![title, knownPriorTitle].includes(titles[0]) || canonicals.length !== 1 || canonicals[0].attrs.href !== url
    || document.nodes(node => node.tag === 'base').length > 0) {
    throw firstPartyFailure(source, 'Canonical Tanla publisher or role identity changed')
  }
  return document
}

function verifyPublisher(html) {
  const document = exactDocument(html, 'Careers', companyCareerPage)
  const entry = document.nodes(node => node.tag === 'a' && document.text(node) === 'Explore Jobs')
  const hasHeading = document.nodes(node => node.tag === 'h2'
    && document.text(node).startsWith('Embark on a journey of Endless Possibilities')).length > 0
  if (!hasHeading || entry.length === 0 || entry.some(node => !URL.canParse(node.attrs.href, companyCareerPage)
    || new URL(node.attrs.href, companyCareerPage).href !== officialJobsHandoffUrl)) {
    throw firstPartyFailure(source, 'Active Tanla careers handoff changed')
  }
}

function labeledFields(document, parent, wrapperClass) {
  const fields = new Map()
  for (const block of document.nodes(node => document.hasClass(node, wrapperClass), parent)) {
    const labels = document.nodes(node => node.tag === 'h5', block)
    const values = document.nodes(node => node.tag === 'p', block)
    if (labels.length !== 1 || values.length !== 1) continue
    const label = document.text(labels[0])
    if (fields.has(label)) return {}
    fields.set(label, document.text(values[0]))
  }
  return { location: fields.get('Location'), department: fields.get('Department') }
}

function readRoster(html) {
  const document = exactDocument(html, 'Jobs Listing', officialJobsHandoffUrl)
  const lists = document.nodes(node => node.attrs.role === 'list' && document.hasClass(node, 'jobs-list_collection-wrapper'))
  if (lists.length !== 1 || !document.nodes(node => node.tag === 'h2' && document.text(node) === 'Tanla Jobs').length) {
    throw firstPartyFailure(source, 'Active Tanla job listing structure changed')
  }
  const items = document.nodes(node => node.attrs.role === 'listitem' && document.hasClass(node, 'w-dyn-item'), lists[0])
  const rows = items.map(item => {
    const titles = document.nodes(node => node.tag === 'h3', item)
    const links = document.nodes(node => node.tag === 'a' && document.text(node) === 'Apply', item)
    const records = document.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden'
      && document.hasClass(node, 'jetboost-list-item'), item)
    const href = links[0]?.attrs.href
    const url = URL.canParse(href, officialJobsHandoffUrl) ? new URL(href, officialJobsHandoffUrl).href : null
    const id = roleId(url)
    const title = titles.length === 1 ? document.text(titles[0]) : null
    const { location, department } = labeledFields(document, item, 'job-list_collection-item-subheading-wrapper')
    if (links.length !== 1 || records.length !== 1 || !id || records[0].attrs.value !== id || !title || !location || !department) {
      throw firstPartyFailure(source, 'Tanla active listing row title, identity, or fields changed')
    }
    return { id, url, title, location, department }
  })
  if (rows.length < 1 || rows.length > 32 || new Set(rows.map(row => row.id)).size !== rows.length) {
    throw firstPartyFailure(source, 'Tanla first page did not provide a bounded unique role list')
  }
  const hasLoadMore = document.nodes(node => node.tag === 'a' && document.text(node) === 'Load More').length > 0
  return { rows, hasLoadMore }
}

function verifiedDescription(document) {
  const sections = document.nodes(node => document.hasClass(node, 'job-content_wrapper'))
  if (sections.length !== 1) return null
  const blocks = document.nodes(node => document.hasClass(node, 'job-content_paragraph-wrapper'), sections[0])
  const values = new Map()
  for (const block of blocks) {
    const headings = document.nodes(node => node.tag === 'h3' && document.hasClass(node, 'title-with-divider'), block)
    const contents = document.nodes(node => document.hasClass(node, 'w-richtext'), block)
    if (headings.length !== 1 || contents.length !== 1) return null
    const heading = document.text(headings[0])
    const text = normalize(document.text(contents[0]))
    if (values.has(heading)) return null
    values.set(heading, text)
  }
  if (!roleSections.slice(0, 4).every(name => extractActiveDescription(values.get(name)))) return null
  const description = roleSections.filter(name => values.get(name)).map(name => `${name}\n${values.get(name)}`).join('\n\n')
  const criteria = roleSections.slice(2, 4).map(name => values.get(name)).join(' ')
  const experience = [...new Set([...criteria.matchAll(/\b(\d+(?:\s*[-–]\s*\d+|\+)?)\s+years?\b/gi)]
    .map(match => `${match[1].replace(/\s*[-–]\s*/g, '-')} years`))]
  return { description, experience: experience.length === 1 ? experience[0] : null }
}

function applicationPrefillVerified(document, html) {
  const sections = document.nodes(node => node.attrs.id === 'apply' && document.hasClass(node, 'section_job-form'))
  if (sections.length !== 1) return false
  const forms = document.nodes(node => node.tag === 'form' && node.attrs.id === 'wf-form-Job-Form' && !node.attrs.action, sections[0])
  if (forms.length !== 1) return false
  const roleInputs = document.nodes(node => node.tag === 'input' && ['designation-field', 'department-field'].includes(node.attrs.id), forms[0])
  return roleInputs.length === 2 && new Set(roleInputs.map(node => node.attrs.id)).size === 2
    && activeScripts(html).some(script => script.trim() === formPrefill)
}

function currentJob(html, row, now) {
  const priorTitle = row.id === 'ai-ml-engineer' && row.title === 'Data Scientist – Generative AI (LLMs & RAG)' ? 'AIML Eng - II / III' : null
  const document = exactDocument(html, row.title, row.url, priorTitle)
  const headers = document.nodes(node => document.hasClass(node, 'careers-header_grid'))
  const breadcrumbs = document.nodes(node => document.hasClass(node, 'breadcumb-box'))
  if (headers.length !== 1 || !breadcrumbs.some(block => document.nodes(node => node.tag === 'a'
    && node.attrs.href === homepageUrl && document.text(node) === 'Tanla', block).length === 1)) {
    throw firstPartyFailure(source, 'Tanla detail employer or active role header changed')
  }
  const titles = document.nodes(node => node.tag === 'h1' && node.attrs.id === 'job-title', headers[0])
  const { location, department } = labeledFields(document, headers[0], 'careers-header_subtitle-wrapper')
  const local = location?.match(/^([^,]+),\s*(.+)\s+IN$/)
  if (titles.length !== 1 || document.text(titles[0]) !== row.title || location !== row.location
    || department !== row.department || !local) {
    throw firstPartyFailure(source, 'Tanla detail title, department, or explicit India location differs from its active listing')
  }
  const criteria = verifiedDescription(document)
  if (!criteria) throw firstPartyFailure(source, 'Tanla detail does not expose the complete authored responsibilities and criteria')
  const scrapedAt = now()
  return {
    jobId: row.id, requisitionId: row.id, title: row.title, company: companyName, department, source,
    location: `${local[1]}, ${local[2]}, ${countryFilter}`, city: local[1], country: countryFilter,
    sourceUrl: row.url, link: row.url, applyUrl: row.url, applicationFormPrefillVerified: applicationPrefillVerified(document, html),
    applicationAvailability: { url: row.url, status: 'unverified', reasonCode: 'webflow-form-submission-unverified', checkedAt: scrapedAt },
    employmentType: null, postingDate: null, closingDate: null, experienceRequired: criteria.experience,
    minimumQualification: null, preferredQualification: null, requiredSkills: [],
    jobDescription: criteria.description, sourceDescription: criteria.description, scrapedAt,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

function sameRoster(opening, closing) {
  const expected = new Map(opening.rows.map(row => [row.id, JSON.stringify(row)]))
  return opening.hasLoadMore === closing.hasLoadMore && opening.rows.length === closing.rows.length
    && closing.rows.every(row => expected.get(row.id) === JSON.stringify(row))
}

export async function runCurrentTanla({ fetchImpl = globalThis.fetch, signal, now, maxJobs }) {
  const reader = createFirstPartyDocumentReader({ signal, sourceTimeoutMs: 120000, requestTimeoutMs: 18000,
    fetchImpl: (url, init) => fetchImpl(url, { ...init, headers: { ...init.headers,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    } }),
  }, { source, urls: [companyCareerPage, officialJobsHandoffUrl], roleURL: url => Boolean(roleId(url)), requestTimeoutCeilingMs: 18000 })
  const read = async url => {
    const page = await reader.read(url)
    if (page.headers['cf-mitigated'] === 'challenge' || page.headers['x-amzn-waf-action'] === 'challenge' || accessTitle.test(page.body)) {
      throw firstPartyFailure(source, 'Tanla public access challenge', { status: page.status, failureKind: 'blocked_or_access_denied' })
    }
    return page.body
  }
  const holds = []
  let publisherVerified = false
  let opening
  let closingMatched = false
  let terminal
  let stageUrl = companyCareerPage
  const result = (jobs, reason) => {
    const { receipts } = reader.stats()
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      source, publisherVerified, openingVisibleRows: opening?.rows.length ?? null, finalNativeInventoryMatch: closingMatched,
      paginationControlDeclared: opening?.hasLoadMore ?? null, verifiedCurrentRows: jobs.length, heldRoles: holds,
      ...(terminal ? { terminal } : {}), sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      companyGlobalTotal: null, companyIndiaTotal: null,
    } })
    const pagesFetched = receipts.filter(receipt => receipt.status !== null).length
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: stageUrl, firstParty: publisherVerified,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: now(), reason })
  }

  try {
    verifyPublisher(await read(stageUrl))
    publisherVerified = true
    stageUrl = officialJobsHandoffUrl
    opening = readRoster(await read(stageUrl))
    const rows = maxJobs ? opening.rows.slice(0, maxJobs) : opening.rows
    const jobs = []
    for (const row of rows) {
      stageUrl = row.url
      try {
        reader.allowRole(row.url)
        jobs.push(currentJob(await read(row.url), row, now))
      } catch (error) {
        signal?.throwIfAborted()
        if (error.failureKind === 'blocked_or_access_denied') throw error
        holds.push({ id: row.id, url: row.url, status: error.status ?? null, reason: error.message })
      }
    }
    stageUrl = officialJobsHandoffUrl
    closingMatched = sameRoster(opening, readRoster(await read(stageUrl)))
    if (!closingMatched) return result([], 'tanla-opening-closing-first-page-roster-changed')
    return result(jobs, 'tanla-verified-first-page-company-inventory-unverified')
  } catch (error) {
    signal?.throwIfAborted()
    terminal = { url: stageUrl, status: error.status ?? null, reason: error.message }
    if (error.failureKind === 'blocked_or_access_denied') return result([], 'tanla-public-access-boundary')
    return result([], 'tanla-current-authority-or-inventory-unverified')
  } finally {
    reader.close()
  }
}
