import { isDeepStrictEqual } from 'node:util'
import { decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' })
const CORPORATE_OFFICES = new Set(['Austin', 'Geneva', 'London', 'Alexandria'])
const REMOTE_COUNTRY = { 'Remote USA': 'US', 'Remote DEU': 'DE', 'Remote AUS': 'AU' }
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const byName = (left, right) => left.localeCompare(right)
const saneCountry = value => typeof value === 'string' && /^[A-Z]{2}$/.test(value)
  && !['EU', 'UN', 'ZZ', 'XA', 'XB', 'QO'].includes(value) && countryNames.of(value) !== value

export function boardLocations(row) {
  return [...new Set([row.categories?.location, ...(row.categories?.allLocations ?? [])].map(clean).filter(Boolean))].sort(byName)
}

function nativeOffices(rows) {
  const entries = new Map()
  for (const row of rows) {
    const sites = boardLocations(row), site = sites[0]
    if (sites.length !== 1 || !CORPORATE_OFFICES.has(site) || row.workplaceType === 'remote' || !saneCountry(row.country)) continue
    const records = entries.get(site) ?? []
    records.push({ id: row.id, country: row.country })
    entries.set(site, records)
  }
  return new Map([...entries].filter(([, records]) => new Set(records.map(record => record.country)).size === 1)
    .map(([site, records]) => [site, { country: records[0].country, recordIds: records.map(record => record.id).sort(byName) }]))
}

function publicDetail(html, row) {
  const raw = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  const schemas = raw.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    try {
      const data = JSON.parse(node.raw)
      return Array.isArray(data) ? data : data?.['@graph'] ?? [data]
    } catch {
      return []
    }
  }).filter(model => model?.['@type'] === 'JobPosting')
  if (schemas.length !== 1 || schemas[0].hiringOrganization?.name !== 'Sonar'
    || clean(decodeNativeEntities(schemas[0].title ?? '')) !== clean(row.text)
    || !doc.nodes(node => node.tag === 'h2' && doc.text(node) === clean(row.text)).length
    || raw.nodes(node => node.tag === 'base').length) return null
  const structured = Array.isArray(schemas[0].jobLocation) ? schemas[0].jobLocation : [schemas[0].jobLocation]
  const places = structured.map(place => ({ name: clean(place?.address?.addressLocality), country: clean(place?.address?.addressCountry) }))
  const locationNames = [...new Set(places.map(place => place.name).filter(Boolean))].sort(byName)
  if (!isDeepStrictEqual(locationNames, boardLocations(row))) return null
  const criterion = doc.nodes(node => ['p', 'li', 'span'].includes(node.tag)).map(doc.text).find(text =>
    /^Be based in the San Francisco Bay Area and excited to work (?:out )?in person with the team in (?:our|the) San Mateo office\.?$/i.test(text))
  return { places, criterion: criterion ?? null }
}

export async function qualifySonarWorksites(records, readDetail) {
  const offices = nativeOffices(records), proofs = new Map(), held = []
  const mapped = []
  for (const row of records) {
    const labels = boardLocations(row), countries = []
    let source = 'exact-native-posting-country'
    if (labels.length === 1 && saneCountry(row.country) && (row.workplaceType !== 'remote' || REMOTE_COUNTRY[labels[0]] === row.country)) {
      countries.push({ name: labels[0], country: row.country })
    } else {
      const detail = publicDetail(await readDetail(row), row)
      if (detail && labels.length > 1 && row.workplaceType !== 'remote') {
        const places = labels.map(name => ({ name, country: offices.get(name)?.country }))
        const primary = places.find(place => place.name === row.categories.location)
        if (primary?.country === row.country && places.every(place => saneCountry(place.country))
          && detail.places.every(place => !place.country || places.some(site => site.name === place.name && site.country === place.country))) {
          countries.push(...places)
          source = 'exact-hosted-role-and-same-native-board-office-countries'
        }
      } else if (detail?.criterion && labels.length === 0 && row.workplaceType === 'onsite' && row.country === 'US'
        && detail.places.every(place => !place.country || place.country === 'US')) {
        countries.push({ name: 'San Mateo', country: 'US' })
        source = 'exact-hosted-role-san-mateo-criterion-and-native-country'
      }
    }
    if (!countries.length) {
      held.push({ id: row.id, title: row.text, nativeCountry: row.country ?? null, reason: 'role-worksite-unverified' })
      mapped.push(row)
      continue
    }
    proofs.set(row.id, { source, sites: countries })
    const labelsByName = new Map(countries.map(place => [place.name, `${place.name}, ${countryNames.of(place.country)}`]))
    const primary = row.categories.location || countries[0].name
    mapped.push({ ...row, categories: { ...row.categories, location: labelsByName.get(primary),
      allLocations: countries.map(place => labelsByName.get(place.name)) } })
  }
  return { mapped, proofs, held, nativeOfficeEvidence: [...offices].map(([name, proof]) => ({ name, ...proof })) }
}
