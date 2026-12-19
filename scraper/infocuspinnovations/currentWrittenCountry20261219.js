import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'

// A written country must finish a worksite component. Any Unicode punctuation
// or symbol separates components, including periods and unspaced dashes; the
// country can also follow a whitespace-separated locality. Requiring its right
// boundary to end that component avoids interpreting Japan Nagar, Georgia
// Colony or New Zealand Road as country labels. Never map a city to a country.
const names=new Set()
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
 const name=nativeCountryName(String.fromCharCode(a,b));if(name&&name.length>2)names.add(name)
}
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')
const punctuation=String.raw`[\p{P}\p{S}\r\n\u2028\u2029]`
// Consume only one left separator. Searching reaches the final separator before
// a country naturally, without rescanning long runs of leading whitespace.
const expression=new RegExp('(?:^|'+punctuation+'|\\s)('+[...names].sort((a,b)=>b.length-a.length).map(escape).join('|')+')\\s*(?=$|'+punctuation+')','giu')
// These are country aliases only, never arbitrary two-letter state/region codes.
// A final dot belongs to an abbreviation, not a boundary before another word.
const aliasCountries=new Map([['US','US'],['USA','US'],['UK','GB'],['GB','GB'],['UAE','AE']].map(([alias,code])=>[alias,nativeCountryName(code)]))
const aliasEnd='(?=$|(?!\\.)'+punctuation+')'
const aliases=new RegExp('(?:^|'+punctuation+'|\\s)((?:U\\.S(?:\\.A)?|U\\.K|G\\.B|U\\.A\\.E)\\.?|(?:USA|UK|GB|UAE)\\.?)\\s*'+aliasEnd,'giu')
// Bare US needs a whole punctuated worksite component, in uppercase. Ordinary
// prose such as "work with us" or "Contact US" cannot supply country evidence.
const bareUS=new RegExp('(?:^|'+punctuation+')\\s*(US)\\.?\\s*'+aliasEnd,'gu')
const countriesIn=value=>{
 const normalized=value.normalize('NFKC')
 const matches=[...normalized.matchAll(expression)].map(match=>({index:match.index,country:nativeCountryName(match[1])}))
 for(const pattern of[aliases,bareUS])for(const match of normalized.matchAll(pattern))matches.push({index:match.index,country:aliasCountries.get(match[1].replaceAll('.','').toUpperCase())})
 return matches.sort((a,b)=>a.index-b.index).map(match=>match.country).filter(Boolean)
}
export function writtenWorksiteCountries(location){
 const values=[location?.name,location?.description,...Object.entries(location?.address??{}).filter(([key])=>!['@type','addressCountry'].includes(key)).map(([,value])=>value)]
 return [...new Set(values.filter(value=>typeof value==='string').flatMap(countriesIn))]
}
