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
export function writtenWorksiteCountries(location){
 const values=[location?.name,location?.description,...Object.entries(location?.address??{}).filter(([key])=>!['@type','addressCountry'].includes(key)).map(([,value])=>value)]
 return [...new Set(values.filter(value=>typeof value==='string').flatMap(value=>[...value.normalize('NFKC').matchAll(expression)].map(match=>nativeCountryName(match[1]))).filter(Boolean))]
}
