import { isDeepStrictEqual } from 'node:util'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { greenhouseLocationSegments, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'

const UK_GROUP = 'Cardiff, London or Remote (UK)'
const UK_GROUP_QUALIFIED = 'Cardiff, United Kingdom; London, United Kingdom; Remote (UK)'
const CITY_ADDRESSES = [['London', 'United Kingdom', 'UK'], ['Dublin', 'Ireland', 'Ireland'], ['Barcelona', 'Spain', 'Spain']]
const OFFICE_ALTERNATIVES = /^📍\s*This role can be based in our London or Barcelona offices?, but (?:we['’]re (?:also )?open to )distributed working within the UK\b/i
const headingPins = (html, visible = false) => {
  const doc = visible ? readVisibleNativeDocument(html, { strict: true }) : readNativeDocument(html)
  return doc.nodes(node => node.tag === 'p').map(doc.text).filter(line => /^📍\s*/u.test(line))
}
const pinnedPlace = line => line.replace(/^📍\s*/u, '').split('|')[0].trim().replace(/\s*\(Hybrid\)$/i, '')

function currentOffices(activeRoles) {
  const proofs = new Map()
  for (const [city, country, publishedCountry] of CITY_ADDRESSES) {
    const definitions = activeRoles.flatMap(row => row.offices).filter(office => office.name === city)
    const office = definitions[0]
    if (!office || office.location != null || office.child_ids?.length !== 0
      || !definitions.every(definition => isDeepStrictEqual(definition, office))) continue
    const witness = activeRoles.find(row => row.location.name === city && row.offices.length === 1 && row.offices[0].id === office.id
      && !hasUnhandledGreenhouseGeography(row) && headingPins(decodeNativeEntities(row.content)).some(line =>
        pinnedPlace(line) === `${city}, ${publishedCountry}`))
    if (witness) proofs.set(city, { name: city, id: office.id, country, witnessId: witness.id, witnessUrl: witness.absolute_url })
  }
  return proofs
}

function hostedAlternative(html, row) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const locations = doc.nodes(node => doc.hasClass(node, 'job__location')).map(doc.text)
  return canonical.length === 1 && [row.absolute_url, row.absolute_url.replace(/^https:/, 'http:')].includes(canonical[0])
    && isDeepStrictEqual(activeHead(html).titles, [`Job Application for ${row.title.trim()} at Monzo`])
    && isDeepStrictEqual(locations, [row.location.name]) && headingPins(html, true).some(line => OFFICE_ALTERNATIVES.test(line))
}

export async function qualifyMonzoWorksites(rows, readRole) {
  const active = rows.filter(row => !isGreenhouseProspectPost(row))
  const offices = currentOffices(active), worksiteProofs = new Map()
  const mapped = []
  for (const row of rows) {
    if (isGreenhouseProspectPost(row) || hasUnhandledGreenhouseGeography(row)) {
      mapped.push(row)
      continue
    }
    const names = greenhouseLocationSegments(row.location.name)
    const pins = headingPins(decodeNativeEntities(row.content))
    const barcelona = offices.get('Barcelona')
    const ownAlternatives = barcelona && offices.has('London') && names.includes('Barcelona')
      && !row.offices.some(office => office.id === barcelona.id) && pins.some(line => OFFICE_ALTERNATIVES.test(line))
      && hostedAlternative(await readRole(row.absolute_url), row)
    const qualify = label => {
      if (label === UK_GROUP) return UK_GROUP_QUALIFIED
      const identity = offices.get(label)
      if (!identity) return label
      const assigned = row.offices.some(office => office.id === identity.id && office.name === label)
      const explicitPin = pins.some(line => pinnedPlace(line) === `${label}, ${label === 'London' ? 'UK' : identity.country}`)
      const authoredOffice = label === 'Barcelona' && ownAlternatives
      const assignedUK = label === 'London' && row.offices.some(office => office.name === UK_GROUP)
      if (!assigned && !explicitPin && !authoredOffice && !assignedUK) return label
      worksiteProofs.set(`${row.id}:${label}`, { jobId: row.id, officeId: identity.id, location: label, country: identity.country, witnessId: identity.witnessId,
        basis: assigned ? 'same-current-native-office-id' : explicitPin ? 'exact-role-country'
          : authoredOffice ? 'matching-current-owned-office-and-exact-hosted-role' : 'explicit-assigned-uk-office' })
      return `${label}, ${identity.country}`
    }
    const locations = names.map(qualify)
    const assignedOffices = row.offices.map(office => {
      if (office.location != null) return office
      const location = qualify(office.name)
      return location === office.name ? office : { ...office, location }
    })
    mapped.push({ ...row, location: { ...row.location, name: locations.join('; ') }, offices: assignedOffices })
  }
  return { mapped, officeProofs: [...offices.values()], worksiteProofs: [...worksiteProofs.values()] }
}
