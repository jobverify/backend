import { isDeepStrictEqual } from 'node:util'

import { geography } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { greenhouseCountryLabels, greenhouseLocationLabels } from '../../scraper-support/utils/greenhouseLocations.js'

const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const unitedStates = 'United States'
const canada = 'Canada'
const unitedKingdom = 'United Kingdom'
const mexico = 'Mexico'
const reviewedCombinedLocations = new Map([
  ['Canada (Remote), United States (Remote)', [canada, unitedStates]],
  ['Canada (Remote) or United States (Remote) or Mexico City, Mexico (Hybrid)', [canada, unitedStates, mexico]],
  ['Canada (Remote), United States (Remote), United Kingdom (Remote) Mexico City, Mexico - Hybrid', [canada, unitedStates, unitedKingdom, mexico]],
  ['Remote, Canada (EST) OR Remote, US (EST) OR Remote, UK', [canada, unitedStates, unitedKingdom]],
])

function roleCountries(model) {
  const { detail, nativeRoleBinding: binding } = model
  if (!binding.nativeVacancyQualified || !binding.nativeCalendarEvidence.activePublicationQualified
    || binding.nativeIndiaEvidence.unhandledGeography) return null
  if (binding.nativeIndiaEvidence.indiaQualified) return ['India']

  const native = geography(detail, { nodes: new Map() })
  if (native.sourceNativeCountryConflict || native.sourceNativeCountries.includes('India')
    || binding.nativeIndiaEvidence.explicitIndiaLabels.length) return null

  // An extra label supplied by a structured role record still needs country evidence.
  const location = normalize(detail.location?.name)
  const ownLabels = new Set([...greenhouseLocationLabels(detail), ...greenhouseCountryLabels(detail)].map(normalize))
  if (binding.nativeIndiaEvidence.labels.some(label => !ownLabels.has(normalize(label)))) return null
  if (!native.sourceCountryScopeUnresolved) return native.sourceNativeCountries.toSorted()

  const combined = reviewedCombinedLocations.get(location)
  if (combined && native.sourceNativeCountryEvidence.assignedOffices.every(office => office.country)) {
    return [...new Set([...combined, ...native.sourceNativeCountries])].sort()
  }
  const description = binding.nativeDescriptionText
  if (location === 'San Francisco (Hybrid) OR New York, Remote' && native.sourceNativeCountries.length === 1
    && native.sourceNativeCountries[0] === unitedStates
    && /\bcandidates currently residing in San Francisco, CA or New York, NY\b/i.test(description)) return [unitedStates]

  const offices = detail.offices ?? []
  if (location === 'Remote; Remote United States' && offices.length === 1 && offices[0].id === 4031267002
    && offices[0].name === 'Remote' && offices[0].location == null
    && /\bSupport Engineer \(Mountain or Central Time United States\)/i.test(description)) return [unitedStates]
  return null
}

export function qualifyCircleCiBoard(opening, closing) {
  if (!opening.models.length || opening.models.length !== closing.models.length || opening.corporateOnlyRoles.length
    || opening.nativeOnlyPostingIds.length || closing.corporateOnlyRoles.length || closing.nativeOnlyPostingIds.length) return null

  const proofs = phase => phase.models.map(model => ({ id: model.postingId, countries: roleCountries(model) }))
  const openingProofs = proofs(opening)
  const closingProofs = proofs(closing)
  if (closingProofs.some(role => !role.countries?.length) || !isDeepStrictEqual(openingProofs, closingProofs)) return null
  return { worksiteProofs: closingProofs, configuredIndiaVacancies: closingProofs.filter(role => role.countries.includes('India')).length }
}
