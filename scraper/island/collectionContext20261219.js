import {readFileSync} from 'node:fs'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {need,norm} from './currentFacts20261120.js'

const review=JSON.parse(readFileSync(new URL('./collectionContext20261219.json',import.meta.url),'utf8'))
const country=value=>/^(?:UK|U\.K\.?)$/i.test(value)?'United Kingdom':nativeCountryName(value)
const locationKey=value=>norm(value).replace(/\b(?:United Kingdom|U\.K\.?|UK)\b\.?/gi,'United Kingdom').toLowerCase()
const regions=new Set(['APAC','APJ','ASIA','EMEA','EUROPE','AMERICAS','LATAM'])

// This is a closed admission grammar, not an attempt to infer arbitrary prose.
// The complete object is clients/customers/applicants, so its places describe
// business remit. Extra clauses, verbs, or unknown places do not pass it.
const neutralRemit=line=>{
 const match=/^(?:Candidates|Applicants|This (?:role|position|job)) (?:will work with|supports?|will support) (?:clients|customers|applicants) (?:in|across|throughout) (.+)\.$/i.exec(line)
 if(!match)return false
 const places=match[1].split(/,\s*|\s+(?:and|or)\s+/i)
 return places.length>0&&places.every(place=>country(place)||regions.has(place.toUpperCase()))
}
const sameCountry=(line,geography)=>{
 // Keep the entire paragraph, including dotted abbreviations and all suffixes.
 const match=/^This (?:role|position|job) is remote and can be based anywhere in (?:the )?(.+)$/i.exec(line)
 return Boolean(match&&geography.country&&country(match[1].replace(/\.$/,''))===geography.country)
}

export function qualifyWrittenContext(row,authored,geography){
 const context=authored.filter(line=>line!==row.title&&line!==row.location)
 for(const model of review.models.filter(model=>model.url===row.url)){
  const mutable=model.workplaceBinding==='native-workplace-only'
  const title=mutable?model.title.replaceAll(model.location,row.location):model.title
  const namedCountry=country(row.location)
  const nativeOnlyPlace=mutable&&(row.location===model.location||Boolean(namedCountry&&namedCountry===geography.country)||Boolean(geography.authoredWorkplace))
  if(mutable&&!nativeOnlyPlace)continue
  if(row.title!==title||(!mutable&&locationKey(row.location)!==locationKey(model.location)))continue
  let next=0,changed=false,admitted=true
  for(const line of context){
   if(line===model.context[next]){next++;continue}
   const explicitIndia=mutable&&geography.country==='India'&&line==='This role will be remotely based in India.'
   if(explicitIndia||neutralRemit(line)||sameCountry(line,geography)){changed=true;continue}
   admitted=false;break
  }
  if(admitted&&next===model.context.length)return changed
 }
 need(false,'authored workplace conflicts with or lacks reviewed complete criteria context')
}
