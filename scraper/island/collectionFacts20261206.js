import {readFileSync} from 'node:fs'
import {parse} from 'acorn'
import {readReviewedClientProgram} from '../../scraper-support/utils/reviewedClientProgram.js'
import {extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {readNativeStatusTextBlocks,findExplicitNativeClosure} from '../../scraper-support/utils/sourceAvailability.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'
import {page,need,one,norm,cls,enabled,fieldsFacts,key,countries,schemaJobs} from './currentFacts20261120.js'
import {readOwnLoader} from './currentProtocol20261120.js'
import {qualifyWrittenContext} from './collectionContext20261219.js'

export const HOME='https://www.island.io/'
export const BOARD=HOME+'careers'
const profile=JSON.parse(readFileSync(new URL('./collectionProfile20261206.json',import.meta.url),'utf8'))
const ownRole=url=>/^https:\/\/www\.island\.io\/(?:positions\/position-[\da-f]{2}_[\da-f]{3}|open-positions\/position-\d+)$/i.test(url)
const walk=(node,visit)=>{if(!node||typeof node!=='object')return;visit(node);for(const [k,v]of Object.entries(node))if(!['start','end','raw'].includes(k)){if(Array.isArray(v))v.forEach(c=>walk(c,visit));else walk(v,visit)}}
const locationAliases={'dallas hq':'Dallas','dallas, tx':'Dallas','reading':'Reading, UK'}
const departmentAliases={'engineering':'R&D','technical account manager':'Technical Account Management'}
const businessField=/^(?:.*country.*|.*location.*|.*employer.*|hiringorganization|company|companyname|active|isactive|published|ispublished|posted|isposted|open|isopen|canapply|allowapplications|acceptingapplications|closed|isclosed|expired|isexpired|archived|isarchived|disabled|isdisabled|removed|isremoved|deleted|isdeleted|status|jobstatus|postingstatus|publicationstatus|availability|availabilitystatus|dateposted|postingdate|posteddate|publishedat|publicationdate|validthrough|closingdate|applicationdeadline|expirydate|expirationdate|lastdatetoapply)$/
const alias=(map,value)=>map[value.toLowerCase()]??value
const metadataFields=(d,root)=>d.nodes(()=>true,root).flatMap(n=>[
 n.attrs,...(n.attrs.itemprop??'').split(/\s+/).filter(Boolean).map(p=>({[p]:n.attrs.content??d.text(n)})),
 ...(n.attrs['data-cms-field']?[{[n.attrs['data-cms-field']]:d.text(n)}]:[]),
])
export const currentHomepage=html=>{
 const d=page(html,HOME)
 need(d.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,HOME).href===BOARD&&/careers/i.test(d.text(n))).length>0,'current own recruitment handoff missing')
 need(/\bIsland\b/.test(one(d.nodes(n=>n.tag==='title'),'corporate title').raw),'current corporate identity changed')
 return{employer:'Island',careers:BOARD}
}
export function collectionListing(html){
 const d=page(html,BOARD),main=one(d.nodes(n=>cls(n,'main-wrapper')),'careers main')
 const programme=one(d.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.includes('[data-jobs-raw]')&&n.raw.includes('jobs-accordion')),'native collection merge program')
 need(readReviewedClientProgram(programme.raw)?.sha256===profile.listingProgramSemanticSha256,'native listing merge/pagination contract changed')
 need(!d.nodes(n=>/pagination|load-more|next-page/i.test((n.attrs.class??'')+' '+(n.attrs.id??''))||n.attrs.rel==='next',main).length,'additional native pages advertised')
 const containers=d.nodes(n=>Object.hasOwn(n.attrs,'data-jobs-raw'),main)
 need(containers.length===2,'both current source collections required')
 const records=containers.flatMap(c=>d.nodes(n=>cls(n,'job-item'),c)).map(item=>{
  const anchor=one(d.nodes(n=>n.tag==='a'&&/^\/(?:positions|open-positions)\//.test(n.attrs.href??''),item),'own role card link')
  const url=new URL(anchor.attrs.href,BOARD).href
  need(ownRole(url)&&enabled(item)&&enabled(anchor),'inactive or unbound native role')
  const title=d.text(one(d.nodes(n=>cls(n,'body-1'),anchor),'native card title'))
  const location=d.text(one(d.nodes(n=>cls(n,'body-2'),anchor),'native card location'))
  const source=item.attrs['data-job-source'],department=item.attrs['data-department']??''
  need(title&&location&&item.attrs['data-location']===location&&['spark','greenhouse'].includes(source),'native card source/location fields changed')
  need((source==='spark')===url.includes('/positions/'),'native source/path contradiction')
  const fields=metadataFields(d,item)
  const businessFields=fields.flatMap(f=>Object.entries(f).filter(([name])=>businessField.test(key(name))).map(([name,value])=>({name:key(name),value})))
  return{url,title,location,source,department,displayLocation:alias(locationAliases,location),displayDepartment:alias(departmentAliases,department),businessFields,fields}
 })
 const links=d.nodes(n=>n.tag==='a'&&/^\/(?:positions|open-positions)\//.test(n.attrs.href??''),main)
 need(records.length<=120&&new Set(records.map(r=>r.url)).size===records.length&&links.length===records.length,'unbounded/duplicate/unaccounted native cards')
 const groups=new Map()
 for(const r of records){const k=r.title.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+'@'+r.displayLocation.toLowerCase();groups.set(k,[...(groups.get(k)??[]),r])}
 const suppressed=[]
 for(const group of groups.values())if(new Set(group.map(r=>r.source)).size>1)suppressed.push(...group.filter(r=>r.source!=='spark'))
 return{records,published:records.filter(r=>!suppressed.includes(r)),suppressed,programme:profile.listingProgramSemanticSha256}
}

// This is an explicit written country alias, not a city lookup. Keep it local
// to the reviewed collection; short state/region tokens are not country proof.
const countryMentions=value=>[...new Set([...countries(value),...(/(?:^|[^\p{L}])U\.?K\.?(?=$|[^\p{L}])/iu.test(String(value))?['United Kingdom']:[]),...(/\b(?:US|USA)\b|\bU\.S\./i.test(String(value))?['United States']:[])])].sort()
function geography(location,authored){
 const nativeLocation=norm(location),matched=profile.geography[nativeLocation]
 let result=matched?{...matched,includesIndia:false,nativeCountry:null,inferred:true,nativeLocation}:null
 if(nativeLocation==='EMEA - Remote; Reading, UK')result={country:null,includesIndia:false,nativeCountry:null,inferred:false,nativeLocation,
  nativeRegions:['EMEA'],nativeNamedCountries:['United Kingdom'],reason:'Both published workplace alternatives are outside India; EMEA is a regional restriction, not a worldwide-remote label.'}
 const literal=countryMentions(nativeLocation)
 if(!result&&literal.includes('United Kingdom'))need(!/\b(?:APAC|APJ|Asia|worldwide|global(?:ly)?)\b|[;/]|\bor\b/i.test(nativeLocation),'native workplace alternatives require additional scope proof')
 const whole=nativeCountryName(nativeLocation)
 if(!result&&(whole||literal.length===1)){
  const country=whole??literal[0]
  result={country,includesIndia:country==='India',nativeCountry:country,inferred:false,nativeLocation}
 }
 const authoredIndia=authored.some(t=>/^\*?\s*This role will be remotely based in India[.!*]?\s*$/i.test(t))
 if(!result&&authoredIndia&&/^(?:APAC(?: - Remote)?|Remote|India)$/i.test(nativeLocation))result={country:'India',includesIndia:true,nativeCountry:'India',inferred:false,nativeLocation,authoredWorkplace:'This role will be remotely based in India.'}
 need(result,'unknown native workplace')
 return result
}
const countryFields=new Set(['country','countrycode','workcountry','jobcountry','addresscountry','workplacecountry'])
const locationFields=new Set(['location','joblocation','worklocation','workplace','workplacelocation'])
function metadata(fields,lines,geo,at){
 const dates={publications:[],expiries:[]},declaredCountries=[]
 for(const values of [...fields,...lines.flatMap(line=>{const m=/^([^:]{1,40}):\s*(.+)$/.exec(line);return m?[{[m[1]]:m[2]}]:[]})]){
  const controls={}
  for(const [name,value]of Object.entries(values)){
   const normalized=key(name)
   if(countryFields.has(normalized)){
    const country=nativeCountryName(typeof value==='string'?value:value?.name)
    need(country&&country===geo.country,'native typed workplace country contradiction');declaredCountries.push(country)
   }else if(locationFields.has(normalized)){
    const literal=countryMentions(typeof value==='string'?value:value?.name)
    need(literal.every(c=>c===geo.country||geo.nativeNamedCountries?.includes(c)),'native labelled workplace contradiction')
   }else controls[name]=value
  }
  fieldsFacts(controls,{employers:['Island'],at,dates})
 }
 return{dates,declaredCountries:[...new Set(declaredCountries)]}
}
function application(d,main,row){
 if(row.source==='greenhouse'){
  const section=one(d.nodes(n=>n.attrs.id==='apply-form',main),'native application section')
  one(d.nodes(n=>n.attrs.id==='grnhse_app',section),'native Greenhouse mount')
  const loader=readOwnLoader(d)
  return{platform:'greenhouse',account:'island',nativeId:new URL(row.url).pathname.split('position-')[1],url:row.url+'#apply-form',programURL:loader.programURL,activated:false}
 }
 const mount=one(d.nodes(n=>n.tag==='script'&&n.attrs.type==='comeet-applyform',main),'native Comeet mount')
 const nativeId=new URL(row.url).pathname.split('position-')[1].replace('_','.').toUpperCase()
 need(mount.attrs['data-position-uid']===nativeId,'native Comeet position identity changed')
 const script=one(d.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.includes('COMEET.init(')),'declared Comeet account program')
 const calls=[];walk(parse(script.raw,{ecmaVersion:'latest'}),n=>{if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&!n.callee.computed&&n.callee.object.name==='COMEET'&&n.callee.property.name==='init')calls.push(n)})
 const config=one(calls,'Comeet account declaration').arguments[0]
 need(config?.type==='ObjectExpression','literal Comeet account required')
 need(config.properties.every(p=>p.type==='Property'&&!p.computed&&p.kind==='init'),'literal Comeet configuration fields required')
 const accountFields=config.properties.filter(p=>['company-uid','company-name'].includes(p.key.name??p.key.value))
 need(accountFields.length===2&&accountFields.every(p=>p.value.type==='Literal'),'literal Comeet employer account fields required')
 const fields=Object.fromEntries(config.properties.filter(p=>p.type==='Property'&&p.value.type==='Literal').map(p=>[p.key.name??p.key.value,p.value.value]))
 need(fields['company-uid']==='09.00A'&&fields['company-name']==='island','native Comeet employer account changed')
 return{platform:'comeet',account:'09.00A',nativeId,url:row.url,activated:false}
}
export function collectionRole(html,row,at){
 const d=page(html,row.url),main=one(d.nodes(n=>n.tag==='main'),'own role main')
 const heading=one(d.nodes(n=>n.tag==='h1',main),'own role heading')
 need(enabled(main)&&enabled(heading)&&d.text(heading)===row.title,'native own role identity changed')
 const header=one(d.nodes(n=>n.children.includes(heading),main),'native role header')
 const locationContainer=one(header.children.filter(n=>typeof n==='object'&&n.tag==='div'&&cls(n,'flex_align-center')),'native role workplace')
 const labels=d.nodes(n=>n.tag==='p',locationContainer).map(d.text)
 const location=labels[0]??d.text(locationContainer)
 need(location===row.location,'native listing/detail workplace changed')
 need(schemaJobs(d.models).length===0,'new structured job carrier requires reconciliation')
 const lines=readNativeStatusTextBlocks(main)
 need(!findExplicitNativeClosure(lines),'native vacancy explicitly unavailable')
 const blocks=d.nodes(n=>cls(n,'w-richtext'),main)
 need(blocks.length>=1&&blocks.length<=8&&blocks.some(n=>extractActiveDescription(d.text(n))),'full native criteria missing')
 const fullCriteria=d.text(main)
 need(/\bIsland\s+is\b/.test(fullCriteria),'native authored employer missing')
 const geo=geography(location,lines)
 const fields=metadataFields(d,main)
 const facts=metadata([...row.fields,...fields],lines,geo,at)
 const app=application(d,main,row),criteriaBlocks=blocks.map(n=>({text:d.text(n),empty:!d.text(n)}))
 let contextChanged
 try{contextChanged=qualifyWrittenContext(row,lines,geo)}catch(error){
  error.nativeCriteriaEvidence={url:row.url,title:row.title,nativeLocation:location,fullCriteria,criteriaBlocks,dates:facts.dates,application:app,sourceDetailComplete:false,geographyQualified:false}
  throw error
 }
 return{url:row.url,title:row.title,source:row.source,location,geography:geo,fullCriteria,
  criteriaBlocks,dates:facts.dates,nativeDeclaredCountries:facts.declaredCountries,
  application:app,nativeCountry:geo.nativeCountry,sourceDetailComplete:true,...(contextChanged?{reviewedCriteriaContextChanged:true}:{})}
}
export function reconcileFinalCard(row,role,at){
 need(row.url===role.url&&row.title===role.title&&row.location===role.location&&row.source===role.source,'final native card identity changed')
 const facts=metadata(row.fields,[],role.geography,at)
 const dates={}
 for(const group of ['publications','expiries']){
  dates[group]=[...new Map([...role.dates[group],...facts.dates[group]].map(f=>[JSON.stringify(f),f])).values()]
   .sort((a,b)=>(a.iso??a.calendarDate).localeCompare(b.iso??b.calendarDate))
 }
 return{...role,dates}
}
