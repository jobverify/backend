import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'

const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const same = (left, right) => norm(left).toLowerCase() === norm(right).toLowerCase()
const blank = value => value == null || typeof value === 'string' && norm(value) === ''
const geography = {
  wayanad: { label: 'Wayanad district, Kerala', locality: 'Wayanad', region: 'Kerala', source: 'https://wayanad.gov.in/en/' },
  ramanathapuram: { label: 'Ramanathapuram District', locality: 'Ramanathapuram', region: 'Tamil Nadu', source: 'https://ramanathapuram.nic.in/' },
  amritapuri: { label: 'Ammachilabs, Amritapuri', locality: 'Amritapuri', region: 'Kerala', source: 'https://www.amrita.edu/campus/amritapuri/' },
}
const conflict = () => { throw Object.assign(Error('Ammachi own native workplace country conflict'), { abortRetries: true }) }

// The title, description, qualification and visible location fields below are
// already bound to the same API/schema/native detail at both read boundaries.
// Organization/contact addresses, travel and audience geography are not inputs.
export function ownWorkplaceCountry({ detail, record, currentCountry }) {
  if (!detail.employerScopeQualified) return null
  const field = name => detail.fields.filter(value => value.field === name && value.text)
  const description = field('position_description'), qualifications = field('position_qualifications')
  const titlePlace = /\bField Investigator in Wayanad district, Kerala$/i.exec(norm(detail.nativeTitle))
  let place, evidence
  if (titlePlace && description.some(value => /community-based initiatives[\s\S]*across Kerala\./i.test(value.text))) {
    place = geography.wayanad
    evidence = [{ field: 'position_title', text: detail.nativeTitle }, ...description.map(({ field, text }) => ({ field, text }))]
  }
  const localWork = qualifications.find(value => /\bLocal Residency:\s*Must be willing to work locally within Ramanathapuram District\.(?:\s|$)/i.test(value.text))
  const districtProject = description.find(value => /\blead the on-ground execution of our Ocean Farming\s*\/\s*Aquaculture project in Ramanathapuram District\./i.test(value.text))
  if (localWork && districtProject) {
    if (place && place !== geography.ramanathapuram) conflict()
    place = geography.ramanathapuram
    evidence = [districtProject, localWork].map(({ field, text }) => ({ field, text }))
  }
  const location = field('position_job_location')
  if (location.length === 1 && same(location[0].text, geography.amritapuri.label)
    && same(record.position_job_location_streetAddress, geography.amritapuri.label)) {
    if (place && place !== geography.amritapuri) conflict()
    place = geography.amritapuri
    evidence = [{ field: 'position_job_location', text: location[0].text },
      { field: 'position_job_location_streetAddress', text: record.position_job_location_streetAddress }]
  }
  if (!place) return null
  const alternatives = detail.nativeWorkplaceAlternatives
  // Preserve already ambiguous typed native countries instead of choosing one
  // country from a conflicting name/identifier object or an unrecognized value.
  if (alternatives.some(value => value.countryFieldPresent && !value.countryQualified && !blank(value.rawAddress?.addressCountry))) return null
  const countries = [...detail.nativeCountries, currentCountry, nativeCountryName(record.position_job_location_addressCountry)].filter(Boolean)
  if (countries.some(country => country !== 'India')) conflict()
  const labels = [place.label, place.locality, place.locality + ' district']
  const sameLabel = value => labels.some(label => same(value, label))
  if ([...location.map(value => value.text), record.position_job_location].some(value => !blank(value) && !sameLabel(value))) return null
  if (!blank(record.position_job_location_streetAddress) && !same(record.position_job_location_streetAddress, place.label)) return null
  if (!blank(record.position_job_location_addressLocality) && !sameLabel(record.position_job_location_addressLocality)) return null
  if (!blank(record.position_job_location_addressRegion) && !same(record.position_job_location_addressRegion, place.region)) return null
  if (!blank(record.position_job_location_postalCode) && !(place === geography.amritapuri && same(record.position_job_location_postalCode, '690525'))) return null
  if (!blank(record.position_job_location_remote) && ![false, 'off', 'no', 'false'].includes(record.position_job_location_remote)) return null
  if (!blank(detail.schemaModel.jobLocationType)) return null
  const agrees = alternative => {
    if (alternative.countryQualified) return alternative.country === 'India'
    if (alternative.reasons.some(reason => reason === 'unsupported-native-workplace-shape')) return false
    const address = alternative.rawAddress
    if (!address || typeof address !== 'object') return false
    if (!blank(address.addressRegion) && !same(address.addressRegion, place.region)) return false
    if (place === geography.amritapuri) return same(address.streetAddress, place.label)
      && (blank(address.addressLocality) || same(address.addressLocality, place.locality))
    return same(address.addressLocality, place.locality) || same(address.addressLocality, place.label)
  }
  if (!alternatives.every(agrees)) return null
  // Campus inference requires the same role-owned address in all three native
  // representations; a company contact address alone cannot establish it.
  if (place === geography.amritapuri && alternatives.length !== 1) return null
  return { kind: 'own-role-workplace-with-primary-geography', country: 'India', workplaceLabel: place.label,
    geographySources: [place.source], evidence, nativeCountryFieldsPreserved: true }
}
