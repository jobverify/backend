const regionalOfficeId = 4038995002

const reviewedRegionalOffices = new Set([4011681002, 4038990002, 4095596002])
const reviewedRemoteCountries = new Map([
  ['armenia', 'Armenia'], ['georgia', 'Georgia'], ['germany', 'Germany'], ['greece', 'Greece'],
  ['netherlands', 'Netherlands'], ['poland', 'Poland'], ['portugal', 'Portugal'], ['serbia', 'Serbia'], ['spain', 'Spain'],
])

export function isWorkatoAdministrativeOfficeAncestor(node, office) {
  return reviewedRegionalOffices.has(office.id) && office.parent_id === regionalOfficeId && node.id === regionalOfficeId
    && node.parent_id == null && node.name === 'Region - EMEA' && node.location === 'Porto, Portugal'
}

export function resolveWorkatoWorksites(post, countries) {
  const description = post.sourceNativeContentText || ''
  if (!/\blocation:\s*remote\b/i.test(description)) return countries
  const match = /\blocation:\s*remote\s*[\u2013\u2014-]\s*we are hiring candidates based in ([^.!?]+)\./i.exec(description)
  if (!match) return null

  const listedCountries = match[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map(title => reviewedRemoteCountries.get(title.replace(/^the\s+/i, '').trim().toLowerCase()))
  if (listedCountries.some(country => !country)) return null

  const remoteCountries = new Set(listedCountries)
  return [...countries].every(country => remoteCountries.has(country)) ? remoteCountries : null
}
