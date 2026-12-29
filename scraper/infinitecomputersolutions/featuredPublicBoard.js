import { decodeHTML } from 'entities'

import { nativeHTMLText } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { need } from './currentRead20261219.js'

const origin = 'https://careers.infinite.com'
const source = 'infinitecomputersolutions'
const company = 'Infinite Computer Solutions'
const boardParameters = 'partnerid=26656&siteid=5008'
const publicLink = id => `${origin}/TGnewUI/Search/home/HomeWithPreLoad?${boardParameters}&PageType=JobDetails&jobid=${id}`
const tidy = value => typeof value === 'string' ? decodeHTML(value).replace(/\s+/g, ' ').trim() : ''

export function isCurrentFeaturedRoleURL(value) {
  let url
  try { url = new URL(value) } catch { return false }
  const id = url.searchParams.get('jobid')
  return /^\d+$/.test(id ?? '') && value === publicLink(id)
}

function publicModel(html, id) {
  const document = readNativeDocument(html)
  const inputs = document.nodes(node => node.tag === 'input' && node.attrs.id === id)
  need(inputs.length === 1 && typeof inputs[0].attrs.value === 'string', 'current public posting model unavailable')
  return JSON.parse(inputs[0].attrs.value)
}

function websiteBoardRows(page) {
  need(activeHead(page.text).titles.includes('Search Jobs at | Infinite Computer Solutions'), 'current native board employer title changed')
  const { HotJobs: featured, TotalCount: advertisedTotal } = publicModel(page.text, 'searchResults')
  need(Array.isArray(featured?.Job) && featured.Job.length > 0 && featured.Job.length <= 10
    && Number.isSafeInteger(advertisedTotal) && advertisedTotal >= featured.Job.length, 'current featured vacancy envelope changed')
  const records = featured.Job.map(record => {
    const valueFor = name => record.Questions?.find(field => field.QuestionName === name)?.Value
    const id = tidy(valueFor('reqid')), title = tidy(valueFor('jobtitle')), requisition = tidy(valueFor('autoreq'))
    need(/^\d+$/.test(id) && /^\d+BR$/.test(requisition) && title && record.Link === publicLink(id), 'current featured role identity changed')
    return { id, title, requisition, url: record.Link }
  })
  need(new Set(records.map(record => record.id)).size === records.length, 'current featured role identity repeated')
  return { records, advertisedTotal }
}

function websiteDetail(page, listing) {
  const { JobId: id, Jobdetails: detail } = publicModel(page.text, 'preLoadJSON')
  need(id === listing.id && detail?.JobSiteId === '5008' && detail.Link === listing.url
    && tidy(detail.Title) === listing.title && detail.AutoOptionalReqId === listing.requisition
    && typeof detail.isActive === 'boolean' && Array.isArray(detail.JobDetailQuestions), 'current featured role detail identity changed')
  const questionValues = name => detail.JobDetailQuestions.filter(field => field.QuestionName === name).map(field => field.AnswerValue)
  const locations = questionValues('Location')
  const descriptions = questionValues('Job description')
  const location = locations.length === 1 ? tidy(locations[0]) || null : null
  const description = descriptions.length === 1 ? nativeHTMLText(descriptions[0]) || null : null
  return { ...listing, active: detail.isActive, location, country: nativeLocationCountryName(location), description }
}

export async function readCurrentFeaturedPublicBoard(page, io) {
  const { records, advertisedTotal } = websiteBoardRows(page)
  const details = []
  for (const record of records) {
    io.allowNativeDetail(record.url)
    details.push(websiteDetail(await io.read(record.url), record))
  }
  return { advertisedTotal, details }
}

export function featuredIndiaCandidates(snapshot) {
  return snapshot.details.filter(role => role.active && role.country === 'India' && hasSourceDescription({ sourceDescription: role.description }))
    .map(role => ({ source, company, jobId: role.id, requisitionId: role.requisition, title: role.title,
      country: role.country, location: role.location, city: null, state: null, jobDescription: role.description,
      sourceUrl: role.url, applyUrl: role.url, link: role.url, postingDate: null, sourceDetailComplete: true,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }))
}
