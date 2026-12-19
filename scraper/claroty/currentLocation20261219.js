// Exact native tuples retained in current-primary-20261219.json.gz. These
// publisher labels identify an explicitly coded country plus its written city;
// no other regional, city-only or newly introduced label is qualified.
const reviewed = [
  { name: 'South Korea, Seoul', country: 'KR', city: 'Seoul', state: 'Seoul Teukbyeol-si' },
  { name: 'UAE, Dubai', country: 'AE', city: 'Dubai', state: 'Dubai' },
]
const names = new Intl.DisplayNames(['en'], { type: 'region' })
const exact = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
const foreignNames = new Set([...new Set(Array.from({length:676}, (_, index) => String.fromCharCode(65 + Math.floor(index / 26), 65 + index % 26))
  .filter(code => code !== 'IN').map(code => names.of(code)).filter(name => name && !/^[A-Z]{2}$/.test(name)))]
  .map(exact).filter(name => name && name !== 'unknown region'))
// These explicit country aliases are not a general interpretation of two-letter
// state/city codes. Dots and fullwidth equivalents normalize within a complete
// authored component; a country word inside an ordinary place is not authority.
for (const alias of ['US', 'USA', 'U.S.', 'U.S.A.', 'United States of America', 'UK', 'U.K.', 'UAE', 'U.A.E.']) foreignNames.add(exact(alias))
const alternatives = [...foreignNames].sort((a, b) => b.length - a.length)
  .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\t ]+')).join('|')
// Match a complete written component, including quoted/dotted aliases. Keep
// newlines as boundaries instead of flattening them into an ordinary place
// name. A space alone is not a boundary: Japan Nagar remains uninferred.
const punctuation = String.raw`[\p{Ps}\p{Pe}\p{Pd},;/\\|:\r\n.?!\u2022\u00b7\u30fb]`
const quote = '["\u0027\u201c\u201d\u2018\u2019]?'
const writtenCountry = new RegExp('(?:^|' + punctuation + ')\\s*' + quote + '(?:' + alternatives + ')' + quote + '\\s*(?=$|' + punctuation + ')', 'iu')
function conflictingWrittenCountry(value) {
  return writtenCountry.test(String(value ?? '').normalize('NFKC'))
}

export function qualifyCurrentClarotyLocation(value, code) {
  if (code === 'IN') {
    for (const field of [value.city, value.state]) {
      if (conflictingWrittenCountry(field)) return false
    }
  }
  if (exact(value.name) === exact(names.of(code))) return true
  return reviewed.some(tuple => tuple.country === code
    && ['name', 'country', 'city', 'state'].every(field => value[field] === tuple[field]))
}
