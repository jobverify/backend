const US = 'United States'

const reviewedUsWorksites = new Set([
  'Dallas, TX', 'Houston, TX', 'Nashville, TN', 'New York, NY', 'Philadelphia, PA',
  'San Francisco, CA', 'Seattle, WA', 'Washington, DC',
])

const reviewedEmeaWorksites = new Map([
  ['Athens, Greece', 'Greece'],
  ['London, United Kingdom', 'United Kingdom'],
  ['Warsaw, Poland', 'Poland'],
])

function reviewedUsPlace(place, description) {
  if (place.country) return place.country === US
  if (reviewedUsWorksites.has(place.originalLabel)) return true
  if (place.originalLabel === 'Dallas-Fort Worth') return /\bthis position in the Dallas area\b/i.test(description)
  return place.originalLabel === 'U.S. Anywhere' && /\bthis role is fully remote in the United States\b/i.test(description)
}

export function resolveLyftWorksites(post) {
  const { primary, assignedOffices, typedMetadata } = post.sourceNativeCountryEvidence ?? {}
  const country = post.country
  if (!post.sourceNativeRoleRouteQualified || !primary?.length || !assignedOffices?.length
    || !country || typedMetadata?.some(item => item.country !== country)) return null

  if (country !== US) {
    const emeaAssignment = assignedOffices.every(({ country: officeCountry, originalOffice }) => !officeCountry
      && originalOffice?.id === 4038219002 && originalOffice.name === 'EMEA' && originalOffice.location === 'EMEA')
    return emeaAssignment && primary.every(place => place.country === country && reviewedEmeaWorksites.get(place.originalLabel) === country)
      ? new Set([country]) : null
  }

  const description = post.sourceNativeContentText || ''
  const philadelphiaPosting = primary.length === 1 && primary[0].originalLabel === 'Philadelphia, PA'
    && /\bjoin our Philadelphia team full-time\b/i.test(description)
  const reviewedOfficeAssignments = assignedOffices.every(({ country: officeCountry, originalOffice }) => officeCountry === US
    || !officeCountry && philadelphiaPosting && originalOffice?.id === 4057512002
      && originalOffice.name === 'Philadelphia Express Drive' && originalOffice.location === ', , ')
  return reviewedOfficeAssignments && primary.every(place => reviewedUsPlace(place, description)) ? new Set([US]) : null
}
