const normalize = value => String(value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()

function readFacet(doc, suffix, heading, indent) {
  const controls = doc.nodes(node => node.tag === 'select' && node.attrs.id?.endsWith(suffix))
  if (controls.length !== 1) return null
  const control = controls[0]
  const labels = doc.nodes(node => node.tag === 'label' && node.attrs.for === control.attrs.id)
  if (labels.length !== 1 || !heading.test(doc.text(labels[0]))) return null
  const [placeholder, ...options] = doc.nodes(node => node.tag === 'option', control)
  if (!placeholder || !/^(?:Please select a value|Veuillez sélectionner une valeur)$/i.test(doc.text(placeholder))) return null

  const rows = []
  for (const option of options) {
    const raw = option.children.length === 1 && typeof option.children[0] === 'string' ? option.children[0] : ''
    const depth = raw.match(/^(?:&nbsp;)*/i)[0].length / '&nbsp;'.length
    const match = /^(\S.*?) \(([1-9]\d{0,5})\)$/.exec(doc.text(option))
    if (!raw || !match || !indent.includes(depth)) return null
    rows.push({ label: match[1], count: Number(match[2]), depth })
  }
  if (!rows.length || new Set(rows.map(row => row.label)).size !== rows.length) return null
  return rows
}

export function readTalentsoftRosterFacts(doc) {
  const title = doc.nodes(node => node.tag === 'title')[0]?.raw ?? ''
  const page = /\(([1-9]\d{0,5}) offres?, page ([1-9]\d?)\)\s*\/\s*Tout afficher\s*$/i.exec(title)
  return {
    page: page ? Number(page[2]) : null,
    total: page ? Number(page[1]) : null,
    geography: readFacet(doc, 'Location_GeographicalAreaCollection', /^(?:Job location|Localisation du poste)\s/i, [6, 9]),
    entities: readFacet(doc, 'OfferCustomBlock4_CustomCodeTableValue2', /^(?:Entity|Entité)\s/i, [0]),
  }
}

export function readTalentsoftCardRegion(doc, card) {
  const lists = doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'ts-offer-list-item__description'), card)
  if (lists.length !== 1) return null
  const fields = lists[0].children.filter(node => typeof node !== 'string')
  return fields.length === 2 && fields.every(node => node.tag === 'li') ? normalize(doc.text(fields[1])) || null : null
}

const byLabel = (a, b) => a.label.localeCompare(b.label)
const facetKey = rows => rows ? JSON.stringify([...rows].sort(byLabel)) : null
const cardKey = row => JSON.stringify([row.id, row.title, row.region])

export function reconcileFrenchRoster(home, pages) {
  const first = pages[0]?.roster
  if (!first?.total || !first.geography || !first.entities) return null
  const [country, ...regions] = first.geography
  const geographicKey = facetKey(first.geography)
  const entityKey = facetKey(first.entities)
  if (country.label !== 'France' || country.depth !== 6 || country.count !== first.total || !regions.length
    || regions.some(row => row.depth !== 9) || regions.reduce((sum, row) => sum + row.count, 0) !== first.total
    || !first.entities.some(row => row.label === 'Air France KLM')
    || first.entities.reduce((sum, row) => sum + row.count, 0) !== first.total) return null
  if (facetKey(home.roster.geography) !== geographicKey || facetKey(home.roster.entities) !== entityKey
    || pages.some(({ roster }, index) => roster.page !== index + 1 || roster.total !== first.total
      || facetKey(roster.geography) !== geographicKey || facetKey(roster.entities) !== entityKey)) return null

  const records = pages.flatMap(page => page.records)
  const ids = new Set(records.map(record => record.id))
  if (records.length !== first.total || ids.size !== records.length) return null
  const publishedKeys = new Set(records.map(cardKey))
  if (!home.records.every(row => publishedKeys.has(cardKey(row)))) return null
  const worksiteCounts = new Map(regions.map(row => [row.label, row.count]))
  for (const { region } of records) {
    const remaining = worksiteCounts.get(region)
    if (!(remaining > 0)) return null
    worksiteCounts.set(region, remaining - 1)
  }
  if ([...worksiteCounts.values()].some(count => count !== 0)) return null

  return {
    publisher: 'AIR FRANCE', country: 'France', mixedPublisherReportedTotal: first.total,
    entityCounts: Object.fromEntries([...first.entities].sort(byLabel).map(({ label, count }) => [label, count])),
    regionCounts: Object.fromEntries([...regions].sort(byLabel).map(({ label, count }) => [label, count])),
    cardPages: pages.map(page => page.records.map(({ id, title, url, region }) => ({ id, title, url, region }))),
    homeCards: home.records.map(cardKey),
  }
}
