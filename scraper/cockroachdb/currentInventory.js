import {parse} from 'acorn'
import {document,decode} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {hasUnhandledGreenhouseGeography,greenhouseCountryLabels} from '../../scraper-support/utils/greenhouseLocations.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const PUBLISHER='https://www.cockroachlabs.com/careers/open-positions/'
const API='https://boards-api.greenhouse.io/v1/boards/cockroachlabs/jobs?content=true'
const text=value=>decode(decode(String(value??''))).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
const countries=new Map(),display=new Intl.DisplayNames(['en'],{type:'region'})
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
 const code=String.fromCharCode(a,b),name=display.of(code)
 if(name&&name!==code&&!['ZZ','EU','UN','XA','XB','QO','EZ'].includes(code))countries.set(name.toLowerCase(),new Intl.Locale('und-'+code).region)
}
for(const [name,code] of Object.entries({UK:'GB',USA:'US',IND:'IN',India:'IN'}))countries.set(name.toLowerCase(),code)
const country=value=>countries.get(text(value).toLowerCase())??null

export function currentPublisherClient(html){
 const doc=document(html)
 if(doc.nodes(node=>node.tag==='section'&&node.attrs.id==='[careers]-open-positions').length!==1
  ||doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'&&node.attrs.href===PUBLISHER).length!==1)return null
 const scripts=doc.nodes(node=>node.tag==='script'&&/^\/_next\/static\/chunks\/9191-[a-f\d]+\.js$/.test(node.attrs.src??''))
 return scripts.length===1?new URL(scripts[0].attrs.src,PUBLISHER).href:null
}

const walk=(node,visit)=>{
 if(!node||typeof node!=='object')return
 visit(node)
 for(const value of Object.values(node))if(Array.isArray(value)){for(const child of value)walk(child,visit)}else if(value&&typeof value==='object')walk(value,visit)
}

// This current client was observed rendering all three department categories.
// Verify its real fetch expression, not a token elsewhere in the shared chunk.
export function declaresCurrentInventory(code){
 try{
  if(typeof code!=='string'||code.length>1000000)return false
  const ast=parse(code,{ecmaVersion:'latest',sourceType:'script'}),modules=[]
  walk(ast,node=>{if(node.type==='Property'&&node.key?.value===37207&&node.value?.type==='FunctionExpression')modules.push(node.value)})
  if(modules.length!==1)return false
  const fetches=[];let nativeLink=false,fullJobs=false
  walk(modules[0],node=>{
   if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='fetch')fetches.push(node)
   if(node.type==='MemberExpression'&&!node.computed&&node.property.name==='absolute_url')nativeLink=true
   if(node.type==='MemberExpression'&&!node.computed&&node.property.name==='reduce'
    &&node.object.type==='MemberExpression'&&!node.object.computed&&node.object.property.name==='jobs')fullJobs=true
  })
  return fetches.length===1&&fetches[0].arguments.length===1&&fetches[0].arguments[0].type==='Literal'
   &&fetches[0].arguments[0].value===API&&nativeLink&&fullJobs
 }catch{return false}
}

export function qualifyCurrentForeignInventory(payload){
 try{
  if(!Array.isArray(payload?.jobs)||!Number.isInteger(payload.meta?.total)
   ||payload.meta.total!==payload.jobs.length||payload.jobs.length>5000||payload.meta.next)return null
  const ids=new Set(),offices=new Map(),intake=[],vacancies=[]
  for(const job of payload.jobs){
   const id=String(job.id),url=new URL(job.absolute_url)
   if(!/^[1-9]\d*$/.test(id)||ids.has(id)||job.company_name!=='Cockroach Labs'||!text(job.title)
    ||url.origin!=='https://www.cockroachlabs.com'||url.username||url.password||url.hash
    ||url.pathname!=='/careers/job/'||[...url.searchParams].length!==1||url.searchParams.get('gh_jid')!==id)return null
   ids.add(id)
   const description=text(job.content)
   if(text(job.title)==='Join our Talent Community!'
    &&description.includes("don't see a position open right now")
    &&description.includes('keep you in mind for future opportunities')){intake.push(id);continue}
   if(!Array.isArray(job.offices)||!job.offices.length||hasUnhandledGreenhouseGeography(job))return null
   for(const office of job.offices){
    const name=text(office.name),label=text(office.location),code=country(label.split(',').at(-1))
    if(!name||!code)return null
    const key=name.toLowerCase(),previous=offices.get(key)
    if(previous&&previous!==code)return null
    offices.set(key,code)
   }
   vacancies.push(job)
  }
  const countryCounts={}
  for(const job of vacancies){
   const locations=text(job.location?.name).split(';').map(text)
   const codes=[]
   for(const location of locations){
    const code=country(location.split(',').at(-1))??offices.get(location.toLowerCase())
    if(!code)return null
    codes.push(code)
   }
   for(const office of job.offices)codes.push(country(text(office.location).split(',').at(-1)))
   for(const label of greenhouseCountryLabels(job))codes.push(country(label))
   if(!codes.length||codes.some(code=>!code||code==='IN'))return null
   for(const code of new Set(codes))countryCounts[code]=(countryCounts[code]??0)+1
  }
  return {globalRecordCount:payload.jobs.length,vacancyCount:vacancies.length,generalIntakeIds:intake,
   countryCounts,jobIds:[...ids],signature:JSON.stringify(payload.jobs.toSorted((a,b)=>a.id-b.id))}
 }catch{return null}
}

export async function verifyCurrentIndiaZero(payload,{fetchText,fetchJson,now}){
 let pagesFetched=1
 const publisher=await fetchText(PUBLISHER);pagesFetched++
 const client=currentPublisherClient(publisher)
 let opening=null,closing=null
 if(client){
  const code=await fetchText(client);pagesFetched++
  if(declaresCurrentInventory(code))opening=qualifyCurrentForeignInventory(payload)
  if(opening){closing=qualifyCurrentForeignInventory(await fetchJson(API));pagesFetched++}
 }
 const complete=Boolean(opening&&closing&&opening.signature===closing.signature),jobs=[]
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:'cockroachdb',
  globalRecordCount:opening?.globalRecordCount??null,vacancyCount:opening?.vacancyCount??null,
  generalIntakeIds:opening?.generalIntakeIds??[],countryCounts:opening?.countryCounts??null,
  jobIds:opening?.jobIds??[],closingCensusMatched:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete}})
 return attachInventoryEvidence(jobs,{status:complete?'verified-empty':'coverage-gap',surface:PUBLISHER,
  firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched,
  reportedTotal:complete?0:null,indiaFacetCount:complete?0:null,verifiedAt:now(),
  reason:complete?`Complete current native inventory: ${opening.vacancyCount} foreign vacancies; ${opening.generalIntakeIds.length} explicit general intake; opening/closing census matches.`
   :'Current publisher binding, country partition or closing native inventory remains unverified.'})
}
