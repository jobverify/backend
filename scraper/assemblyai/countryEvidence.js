const normalized = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : ''
const literalCountries = new Map([
  ['united states', 'US'], ['usa', 'US'], ['us', 'US'],
  ['united kingdom', 'GB'], ['uk', 'GB'], ['gb', 'GB'],
  ['singapore', 'SG'], ['sg', 'SG'], ['india', 'IN'], ['in', 'IN'],
])

const countryList = values => [...new Set(values.filter(Boolean))].sort()
const officeRecords = role => Array.isArray(role.offices) ? role.offices.filter(office => office && typeof office === 'object') : []

function activeOfficeReferences(roles) {
  const references = new Map()
  for (const role of roles) {
    for (const office of officeRecords(role)) {
      if (!Number.isSafeInteger(office.id) || office.id < 1 || typeof office.location !== 'string') continue
      const parts = office.location.split(',').map(normalized)
      const country = literalCountries.get(parts.at(-1))
      if (parts.length < 2 || parts.some(part => !part)) continue
      const address = parts.slice(0, -1)
      for (const label of new Set([normalized(office.name), address[0], address.join(', ')])) {
        if (!label) continue
        const byOffice = references.get(label) ?? new Map()
        const key = `${office.id}:${country}:${office.location}`
        byOffice.set(key, { officeId: office.id, address: office.location, country })
        references.set(label, byOffice)
      }
    }
  }
  return references
}

export function readAssemblyAIWorksites(roles) {
  const references = activeOfficeReferences(roles)
  function qualify(label) {
    const name = normalized(label)
    const direct = literalCountries.get(name)
    if (direct) return { label, country: direct, source: 'explicit country label' }
    const offices = [...(references.get(name)?.values() ?? [])]
    if (offices.length !== 1 || !offices[0].country) return { label, country: null, source: null }
    return { label, country: offices[0].country, source: 'matched current native office address', office: offices[0] }
  }

  return roles.map(role => {
    const location = typeof role.location?.name === 'string' ? role.location.name : ''
    const whole = qualify(location)
    const advertised = whole.country ? [whole] : location.split(',').map(part => qualify(part.trim()))
    const offices = officeRecords(role)
    const assigned = offices.map(office => {
      const parts = typeof office.location === 'string' ? office.location.split(',') : []
      const country = parts.length > 1 ? literalCountries.get(normalized(parts.at(-1))) : null
      const match = country ? { country, source: 'native office address' } : qualify(office.name?.replace(/^Remote\s*-\s*/i, ''))
      return { ...match, label: office.name, officeId: office.id, originalAddress: office.location }
    })
    const advertisedCountries = countryList(advertised.map(entry => entry.country))
    const assignedCountries = countryList(assigned.map(entry => entry.country))
    return { jobId: String(role.id), advertised, assigned, advertisedCountries, assignedCountries,
      conflictingDeclarations: advertisedCountries.length > 0 && assignedCountries.some(country => !advertisedCountries.includes(country)),
      countryScopeUnresolved: !Array.isArray(role.offices) || offices.length !== role.offices.length
        || [...advertised, ...assigned].some(entry => !entry.country) }
  })
}
