import { countryName } from '../native-sources/jobPostingData.js'
import { extractActiveDescription, readNativeDocument } from '../utils/activeNativeHtml.js'

const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const labelKey = value => clean(value).normalize('NFKC').toLowerCase()

function explicitCountry(location) {
  const labels = [clean(location?.countryCode), clean(location?.countryName)].filter(Boolean)
  const countries = new Set(labels.map(countryName))
  return countries.size === 1 ? countries.values().next().value : null
}

function indexOffices(rows) {
  const index = new Map()
  for (const row of rows) {
    for (const location of row.jobLocations) {
      const country = explicitCountry(location)
      for (const label of [location?.city, location?.name].map(labelKey).filter(Boolean)) {
        const countries = index.get(label) ?? new Set()
        countries.add(country)
        index.set(label, countries)
      }
    }
  }
  return index
}

function authoredOffice(html, index) {
  const doc = readNativeDocument(html)
  const labels = new Map()
  for (const node of doc.nodes(node => ['p', 'li', 'div'].includes(node.tag) && !node.inert)) {
    const text = doc.text(node)
    if (text.length > 130) continue
    const label = /^location\s*:\s*(\S.*)$/i.exec(text)?.[1]
    if (label) labels.set(labelKey(label), clean(label))
  }
  if (labels.size !== 1) return null
  const [[key, city]] = labels
  if (/^(?:remote|hybrid|multiple locations)$/i.test(city)) return null
  const countries = index.get(key)
  const country = countries?.size === 1 ? countries.values().next().value : null
  return country ? { city, country, evidence: 'authored-worksite-matching-native-office' } : null
}

export function readKekaIndiaInventory(rows, {
  check, source, company, careersUrl, companyDomain, boardUrl, applicationPath = 'jobdetails/',
  requisitionFromPostingId = false,
}) {
  check(Array.isArray(rows), 'inventory is not an array')
  const ids = new Set()
  for (const row of rows) {
    const id = String(row?.id ?? '')
    check(/^[1-9]\d*$/.test(id) && clean(row.title) && typeof row.description === 'string' && Array.isArray(row.jobLocations),
      'inventory contains an incomplete posting')
    check(!ids.has(id), 'inventory contains a duplicate posting ID')
    ids.add(id)
  }
  const officeIndex = indexOffices(rows)
  const jobs = []
  let unresolved = 0
  for (const row of rows) {
    const locations = row.jobLocations.length
      ? row.jobLocations.map(location => ({
        city: clean(location?.city || location?.name),
        country: explicitCountry(location),
        evidence: 'native-office-country',
      }))
      : [authoredOffice(row.description, officeIndex)]
    if (locations.some(location => !location?.country)) unresolved++
    const india = locations.filter(location => location?.country === 'India')
    if (!india.length) continue
    const cities = [...new Set(india.map(location => location.city).filter(Boolean))]
    const description = extractActiveDescription(row.description)
    check(description, 'India posting is missing its published description')
    const posted = row.publishedOn ? new Date(row.publishedOn) : null
    check(!posted || Number.isFinite(posted.getTime()), 'inventory contains an invalid date')
    const id = String(row.id)
    const sourceUrl = boardUrl + 'jobdetails/' + id
    const applyUrl = boardUrl + applicationPath + id
    jobs.push({
      title: clean(row.title), company, source, jobId: id,
      requisitionId: requisitionFromPostingId ? id : clean(row.jobNumber) || null,
      location: [...cities, 'India'].join(', '), city: cities[0] || null, country: 'India',
      department: clean(row.departmentName) || null, sourceUrl, applyUrl, link: sourceUrl,
      postingDate: posted?.toISOString().slice(0, 10) || null,
      employmentType: row.jobType === 2 ? 'Full-time' : null,
      experienceRequired: clean(row.experience) || null,
      requiredSkills: Array.isArray(row.skillNames) ? row.skillNames.map(clean).filter(Boolean) : [],
      jobDescription: description, companyCareerPage: careersUrl,
      companyDomain, atsPlatform: 'keka',
      sourceCountryEvidence: india,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
    })
  }
  check(!unresolved || jobs.length > 0, 'inventory has no confirmed India roles and unknown geography')
  return {
    jobs: unresolved ? jobs.map(job => ({ ...job, sourceListingComplete: false })) : jobs,
    unresolved,
  }
}

export const kekaRosterSignature = rows => JSON.stringify(rows.map(row => [
  String(row.id), row.title, row.jobLocations, row.description, row.publishedOn, row.jobNumber,
  row.departmentName, row.jobType, row.experience, row.skillNames,
]).sort((left, right) => left[0].localeCompare(right[0])))
