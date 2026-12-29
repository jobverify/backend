import {parse} from 'acorn'
import {decodeNativeEntities,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {greenhouseLocationLabels,hasUnhandledGreenhouseGeography} from '../../scraper-support/utils/greenhouseLocations.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const BOARDS=['discord','discordinternational','internationaleor']
const EMPLOYERS=['Discord','Discord - International','International EOR']
const SURFACE='https://discord.com/careers'
const API=board=>`https://api.greenhouse.io/v1/boards/${board}/jobs?content=true`
const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const members=(node,name)=>node?.type==='MemberExpression'&&!node.computed&&node.property.name===name
const nodes=(root,predicate)=>{
 const found=[]
 const walk=node=>{
  if(!node||typeof node!=='object')return
  if(predicate(node))found.push(node)
  for(const child of Object.values(node))if(Array.isArray(child)){for(const value of child)walk(value)}else if(child&&typeof child==='object')walk(child)
 }
 walk(root);return found
}

// Verify the active module chain and real all-board fetch expression. A board
// name or API string elsewhere in the file does not establish this contract.
export function currentDiscordClient(html,code){
 try{
  if(typeof code!=='string'||code.length>50000)return false
  if(readNativeDocument(html).nodes(node=>node.attrs.class?.split(/\s+/).includes('jobs-list')).length!==1)return false
  const ast=parse(code,{ecmaVersion:'latest',sourceType:'script'})
  const module=id=>{
   const candidates=nodes(ast,node=>node.type==='Property'&&node.key?.value===id)
   return candidates.length===1?candidates[0].value:null
  }
  const constants=module(1452),fetcher=module(6414),renderer=module(9730)
  if(!constants||!fetcher||!renderer)return false
  const arrays=nodes(constants,node=>node.type==='AssignmentExpression'&&members(node.left,'DISCORD_JOB_BOARDS')&&node.right.type==='ArrayExpression')
  if(arrays.length!==1||JSON.stringify(arrays[0].right.elements.map(node=>node.value))!==JSON.stringify(BOARDS))return false
  const imported=nodes(fetcher,node=>node.type==='VariableDeclarator'&&node.init?.type==='CallExpression'
   &&node.init.callee.name===fetcher.params[2].name&&node.init.arguments[0]?.value===1452)
  const exported=nodes(fetcher,node=>node.type==='AssignmentExpression'&&members(node.left,'default')
   &&node.left.object.name===fetcher.params[1].name&&node.right.type==='FunctionExpression')
  if(imported.length!==1||exported.length!==1)return false
  const body=exported[0].right
  const maps=nodes(body,node=>node.type==='CallExpression'&&members(node.callee,'map')
   &&members(node.callee.object,'DISCORD_JOB_BOARDS')&&node.callee.object.object.name===imported[0].id.name)
  if(maps.length!==1||nodes(body,node=>node.type==='CallExpression'&&(members(node.callee,'filter')||members(node.callee,'slice'))).length)return false
  if(!nodes(body,node=>node.type==='CallExpression'&&members(node.callee,'allSettled')
   &&node.callee.object.name==='Promise'&&node.arguments[0]===maps[0]).length)return false
  const callback=maps[0].arguments[0]
  const fetches=nodes(body,node=>node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='fetch')
  if(fetches.length!==1||!nodes(callback,node=>node===fetches[0]).length||fetches[0].arguments.length!==1)return false
  const expression=fetches[0].arguments[0],parts=expression.type==='SequenceExpression'?expression.expressions:[]
  const template=parts.at(-1),assignment=parts[0]
  if(parts.length!==2||template.type!=='TemplateLiteral'||template.expressions.length!==1
   ||template.quasis[0].value.cooked!=='https://api.greenhouse.io/v1/boards/'
   ||template.quasis[1].value.cooked!=='/jobs?content=true'
   ||assignment.type!=='AssignmentExpression'||assignment.operator!=='='
   ||assignment.right.name!==callback.params[0]?.name||assignment.left.name!==template.expressions[0].name)return false
  const rendererImports=nodes(renderer,node=>node.type==='VariableDeclarator'&&node.init?.type==='CallExpression'
   &&node.init.arguments[0]?.type==='CallExpression'&&node.init.arguments[0].callee.name===renderer.params[2].name
   &&node.init.arguments[0].arguments[0]?.value===6414)
  if(rendererImports.length!==1)return false
  const alias=rendererImports[0].id.name
  return nodes(renderer,node=>node.type==='CallExpression'&&members(node.callee,'then')
   &&node.callee.object.type==='CallExpression'&&node.callee.object.callee.type==='SequenceExpression'
   &&members(node.callee.object.callee.expressions.at(-1),'default')
   &&node.callee.object.callee.expressions.at(-1).object.name===alias).length===1
 }catch{return false}
}

const names=new Map(),display=new Intl.DisplayNames(['en'],{type:'region'})
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
 const code=String.fromCharCode(a,b),name=display.of(code)
 if(name!==code&&!['ZZ','EU','UN','XA','XB','QO','EZ'].includes(code))names.set(name.toLowerCase(),code)
}
for(const [name,code] of Object.entries({US:'US',USA:'US',UK:'GB','U.S.':'US','The Netherlands':'NL',IND:'IN'}))names.set(name.toLowerCase(),code)
const country=value=>names.get(clean(value).toLowerCase())??null
const officeCountry=office=>{
 const label=clean(office.location??office.name)
 return /^Remote \(US\)$/.test(label)?'US':country(label.split(',').at(-1))
}
const chicagoWorksite='This position is US-based only. We are seeking candidates located in the Los Angeles, New York City, or Chicago metro areas, or who are willing to relocate to one of those areas. Relocation assistance may be available.'
function ownedChicagoWorksite(boardId,job,office){
 if(boardId!=='discord'||String(job.id)!=='8992991002'||office.id!==4147621002||office.name!=='Chicago, IL'||office.location!==null
  ||job.location?.name!=='Chicago, IL, Los Angeles, CA, New York, NY'||typeof job.content!=='string')return null
 const doc=readNativeDocument(/<p\b/i.test(job.content)?job.content:decodeNativeEntities(job.content))
 const declarations=doc.nodes(node=>node.tag==='p'&&!node.inert).map(doc.text).filter(text=>
  /^(?:This (?:position|role) is (?:US-based|remote|based|open (?:to|in))|We are seeking candidates located)\b/i.test(text))
 if(declarations.length!==1||declarations[0]!==chicagoWorksite)return null
 return{jobId:String(job.id),officeId:office.id,label:office.name,country:'United States',statement:chicagoWorksite}
}

export function qualifyDiscordForeignInventory(payloads){
 try{
  if(payloads.length!==3||payloads.some((row,index)=>row.boardId!==BOARDS[index]))return null
  const records=[],ids=new Set(),aliases=new Map(),worksiteProofs=new Map()
  const alias=(label,code)=>{
   const key=clean(label).toLowerCase()
   if(!key)return
   if(aliases.has(key)&&aliases.get(key)!==code)throw Error('Conflicting current office country')
   aliases.set(key,code)
  }
  for(const [index,{boardId,payload}] of payloads.entries()){
   if(!Array.isArray(payload?.jobs)||payload.jobs.length>5000||payload.meta?.total!==payload.jobs.length||payload.meta.next)return null
   for(const job of payload.jobs){
    const id=String(job.id),url=new URL(job.absolute_url)
    if(!/^[1-9]\d*$/.test(id)||ids.has(id)||job.company_name!==EMPLOYERS[index]||!clean(job.title)
     ||url.href!==`https://job-boards.greenhouse.io/${boardId}/jobs/${id}`
     ||hasUnhandledGreenhouseGeography(job)||!Array.isArray(job.offices)||!job.offices.length)return null
    ids.add(id)
    for(const office of job.offices){
     const code=officeCountry(office)
     if(!code){
      const proof=ownedChicagoWorksite(boardId,job,office)
      if(!proof)return null
      worksiteProofs.set(id,proof)
      continue
     }
     if(code==='IN')return null
     alias(office.name,code);alias(office.location,code)
     if(office.location)alias(office.location.split(',')[0],code)
     // These primary display variants are qualified by explicit countries in
     // the same current office inventory, never by a guessed city dictionary.
     if(code==='US'&&clean(office.location).startsWith('San Francisco,'))alias('San Francisco Bay Area',code)
     if(code==='US'&&clean(office.location).startsWith('Los Angeles,'))alias('Los Angeles Metropolitan Area',code)
     if(code==='US'&&clean(office.location).startsWith('New York,'))for(const label of ['New York Metropolitan Area','New York City Metropolitan Area'])alias(label,code)
     if(code==='US'&&office.name==='Remote (US)')for(const label of ['Remote (U.S.)','Remote (West Coast)','Remote (California, Washington, and Oregon Only)'])alias(label,code)
    }
    records.push(job)
   }
  }
  const ordered=[...aliases.keys()].sort((a,b)=>b.length-a.length)
  const resolve=(label,proof)=>{
   const direct=country(label)
   if(direct)return [direct]
   const localLabel=proof?.label.toLowerCase(),known=localLabel?[...ordered,localLabel].sort((a,b)=>b.length-a.length):ordered
   let remaining=clean(label).toLowerCase();const codes=[]
   while(remaining){
    const key=known.find(key=>remaining===key||remaining.startsWith(key)&&/^(?:\s+or\s+|,\s*)/.test(remaining.slice(key.length)))
    if(!key)return null
    codes.push(key===localLabel?'US':aliases.get(key));remaining=remaining.slice(key.length).replace(/^(?:\s+or\s+|,\s*)/,'')
   }
   return codes.length?codes:null
  }
  const countryCounts={},jobCountries={}
  for(const job of records){
   const labels=greenhouseLocationLabels(job),codes=[]
   if(!clean(job.location?.name)||!labels.length)return null
   for(const label of labels){const found=resolve(label,worksiteProofs.get(String(job.id)));if(!found||found.includes('IN'))return null;codes.push(...found)}
   for(const code of new Set(codes))countryCounts[code]=(countryCounts[code]??0)+1
   if(new Set(codes).size===1)jobCountries[job.id]=display.of(codes[0])
  }
  return {globalJobCount:records.length,boardCounts:Object.fromEntries(payloads.map(row=>[row.boardId,row.payload.jobs.length])),worksiteProofs:[...worksiteProofs.values()],
   countryCounts,jobCountries,signature:JSON.stringify(payloads.map(row=>({boardId:row.boardId,jobs:row.payload.jobs.toSorted((a,b)=>a.id-b.id)})))}
 }catch{return null}
}

export async function qualifyDiscordIndiaZero(jobs,payloads,{html,code,fetchJson,now,maxJobs}){
 let pagesFetched=5
 const opening=!Number.isFinite(maxJobs)&&currentDiscordClient(html,code)?qualifyDiscordForeignInventory(payloads):null
 let closing=null
 if(opening){
  const reads=[]
  for(const boardId of BOARDS){reads.push({boardId,payload:await fetchJson(API(boardId),{method:'GET'})});pagesFetched++}
  closing=qualifyDiscordForeignInventory(reads)
 }
 const complete=Boolean(opening&&closing&&opening.signature===closing.signature)
 for(const job of jobs){
  if(complete&&opening.jobCountries[job.jobId])job.country=opening.jobCountries[job.jobId]
  Object.assign(job,{sourceScopeComplete:false,sourceCompanyWideScopeComplete:false,lifecycleCleanupAllowed:false})
 }
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'discord',globalJobCount:opening?.globalJobCount??null,
  boardCounts:opening?.boardCounts??null,countryCounts:opening?.countryCounts??null,closingCensusMatched:complete,
  worksiteProofs:opening?.worksiteProofs??[],closingWorksiteProofs:closing?.worksiteProofs??[],
  publicInventoryComplete:complete,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false}})
 return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:SURFACE,firstParty:true,
  listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:complete?opening.globalJobCount:null,
  indiaFacetCount:complete?0:null,verifiedAt:now(),reason:complete?
   'Current declared three-board inventory; explicit native foreign countries; stable complete closing census; zero India roles.':
   'Current all-board contract, complete country partition, output limit or closing census remains unverified.'})
}
