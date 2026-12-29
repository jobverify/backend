import { countryName } from '../../scraper-support/native-sources/jobPostingData.js'

function publishedCountry(label, offices) {
  const worksite = /^\s*(Hybrid|Remote) \(([^()]+)\)\s*$/.exec(label)
  if (!worksite) return null
  const [, arrangement, address] = worksite
  const locality = address.split(',').map(part => part.trim())
  const countries = new Set(locality.map(part => countryName(part)).filter(Boolean))
  if (countries.size > 1) return null
  const explicit = countryName(locality.at(-1))
  if (explicit) return explicit

  const matching = offices.filter(office => office.name === `${arrangement} (${locality[0]})`
    && typeof office.location === 'string' && office.location.startsWith(`${address}, `))
  if (matching.length !== 1) return null
  const trailingCountry = matching[0].location.slice(address.length + 2)
  return trailingCountry.includes(',') ? null : countryName(trailingCountry)
}

export function resolveTailscaleWorksites(post, phase) {
  const geo = post.sourceNativeCountryEvidence
  const offices = phase.originalNativeOffices?.offices
  if (!phase.nativeOfficeHierarchyQualified || !Array.isArray(offices) || !geo?.primary?.length
    || !geo.assignedOffices?.length || post.sourceNativeCountries.length !== 1) return null

  const [country] = post.sourceNativeCountries
  if (geo.assignedOffices.some(office => office.country !== country)
    || geo.primary.some(place => (place.country || publishedCountry(place.originalLabel, offices)) !== country)) return null
  return new Set([country])
}
