import { extractPhAppDdo } from '../../scraper-support/phenom/engine.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const id = 'R000110291'
const sequence = 'WAMEGLOBALR000110291EXTERNALENGLOBAL'
const title = 'Assistant to the President and Chief Creative Officer, DC Studios'
const employer = 'Warner Bros. Discovery'
const country = 'United States of America'
const url = 'https://careers.wbd.com/global/en/job/R000110291/Assistant-to-the-President-and-Chief-Creative-Officer-DC-Studios'
const locationFields = ['city', 'state', 'country', 'cityState', 'cityStateCountry', 'location']
const hasIdentity = row => row?.jobId === id && row.reqId === id && row.jobSeqNo === sequence && row.title === title
const hasNoLocations = row => locationFields.every(key => row[key] == null || row[key] === '')
const hasNoOtherOffices = row => [row.multi_location, row.multi_location_array]
  .every(value => value == null || (Array.isArray(value) && value.length === 0))

function matchesPublishedRole(document) {
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonical.length !== 1 || canonical[0].attrs.href !== url || document.nodes(node => node.tag === 'base').length) return false
  const postings = []
  for (const node of document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')) {
    let value
    try {
      value = JSON.parse(node.raw)
    } catch {
      return false
    }
    const entries = Array.isArray(value) ? value : value?.['@graph'] ?? [value]
    if (!Array.isArray(entries)) return false
    postings.push(...entries.filter(entry => entry?.['@type'] === 'JobPosting'))
  }
  if (postings.length !== 1) return false
  const [posting] = postings
  const addresses = [posting.jobLocation].flat().map(location => location?.address)
  return posting.identifier?.value === id && posting.title === title && posting.hiringOrganization?.name === employer
    && addresses.length === 1 && addresses[0]?.addressCountry === ''
    && !posting.applicantLocationRequirements && !posting.jobLocationType
}

export async function confirmUnlocatedWarnerListing(row, { detailUrl, readDetail }) {
  if (!hasIdentity(row) || !hasNoLocations(row) || !hasNoOtherOffices(row)
      || row.isMultiLocation !== false || detailUrl !== url) return null
  const html = await readDetail()
  const payload = extractPhAppDdo(html)?.jobDetail
  const job = payload?.data?.job ?? payload?.data
  if (payload?.status !== 200 || payload.error || payload.success === false
      || !hasIdentity(job) || job.companyName !== employer || !hasNoLocations(job) || !hasNoOtherOffices(job)
      || job.remoteValue !== 'Onsite' || !matchesPublishedRole(readNativeDocument(html))) return null
  const offices = job.standardised_multi_location
  if (!Array.isArray(offices) || offices.length !== 1 || offices[0]?.standardisedCountry !== country
      || offices[0]?.standardisedState !== 'Texas' || typeof job.description !== 'string') return null
  const description = readNativeDocument(job.description)
  const text = description.nodes(node => node.tag === 'root').map(node => description.text(node)).join(' ')
  return /\bThis is a full-time, in-office role based in Austin, Texas\b/i.test(text) ? country : null
}
