import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {activeHead,activeIframeDeclarations,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {recruitmentProgramProfile} from '../../scraper-support/utils/recruitmentProgramProfile.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const source='systechsolutions',career='https://systechusa.com/careers/',us='https://systechusa.com/careers-us/'
const check=(ok,message)=>{if(!ok)throw Error('[systechsolutions] '+message)}
const one=(rows,message)=>{check(rows.length===1,message);return rows[0]}
const hash=value=>createHash('sha256').update(value).digest('hex')
const text=value=>typeof value==='string'?value.trim():''
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const guid=value=>/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
const walk=(node,visit)=>{if(!node||typeof node!=='object')return;visit(node);for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(n=>walk(n,visit));else if(value&&typeof value==='object')walk(value,visit)}}
export const readSystechClient=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true})
 check(JSON.stringify(activeHead(html).titles)===JSON.stringify(['Careers at Systech – Data, AI & Analytics Roles – Systech Solutions']),'current careers identity missing')
 check(doc.nodes(n=>n.attrs.id==='open-positions').length===1,'active native openings section missing')
 check(doc.nodes(n=>n.tag==='a'&&doc.text(n)==='US Job Openings'&&n.attrs.href===us).length===1,'current US openings handoff missing')
 for(const frame of activeIframeDeclarations(html))check(/^https:\/\/www\.youtube\.com\/embed\//.test(frame.href),'additional current recruitment frame unresolved')
 const node=one(doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&(n.raw||'').includes('function loadData()')),'current native jobs client missing')
 const program=parse(node.raw,{ecmaVersion:'latest'})
 check(recruitmentProgramProfile(program,null)==='8b69de62ba3e23bd1eda27d7391e59476ff67d18559ae081f943484a86213c66','current native jobs client program changed')
 const endpoint=name=>{
  const fn=one(program.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name),'current native API function missing'),targets=[]
  walk(fn,n=>{if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&n.callee.name==='fetch'&&n.arguments[0]?.type==='Literal')targets.push(n.arguments[0].value)})
  const declared=one(targets,'current native endpoint is ambiguous'),url=new URL(declared)
  check(url.protocol==='https:'&&/^prod-\d+\.westus\.logic\.azure\.com$/.test(url.hostname)&&url.pathname.startsWith('/workflows/'),'current public endpoint identity changed')
  return url.href
 }
 return {list:endpoint('loadData'),detail:endpoint('fetchApiDataFromHireApp'),role:endpoint('fetchRolesDataFromHireApp'),programSHA256:hash(node.raw)}
}
const readList=payload=>{
 check(Array.isArray(payload)&&payload.length<=50,'native list array missing or exceeds bounded detail capacity')
 const rows=payload.map(row=>{
  const jobId=['cr21b_id','cr21b_jobid','cr21b_jobcode','cr21b_jobnumber','cr21b_reqid','cr21b_jobreqid','_cr21b_jobid_value'].map(key=>text(row[key])).find(Boolean)
  check(guid(jobId)&&text(row.cr21b_jobname),'native list identity missing or changed')
  return {jobId,title:text(row.cr21b_jobname)}
 })
 check(new Set(rows.map(r=>r.jobId)).size===rows.length,'duplicate native job identity')
 return rows
}
const locationCountry=description=>{
 const lines=String(description||'').split(/\r?\n/).map(line=>line.trim()).filter(line=>/^Location\s*:/i.test(line))
 if(lines.length!==1)return {location:null,country:null,sourceNativeCountry:null,countryEvidence:null}
 const location=lines[0].replace(/^Location\s*:\s*/i,'')
 // Interpret the authored work-location line only. Sales markets, time zones,
 // company offices and applicant location fields never type a work country.
 const country=/^(?:Remote\s*\(India-based\)|India|[^,()]+,\s*India)$/i.test(location)?'India':null
 return {location,country,sourceNativeCountry:country,countryEvidence:country?{kind:'native-role-description-location-line',nativeValue:lines[0]}:null}
}
const readDetail=(expected,payload,roles)=>{
 check(Array.isArray(payload)&&payload.length===1,'one native detail record required')
 const row=payload[0]
 check(row.cr21b_jobid===expected.jobId&&text(row.cr21b_jobname)===expected.title&&text(row.cr21b_id),'native detail identity mismatch')
 check(Array.isArray(roles)&&roles.length<=1,'native role template array changed')
 const role=roles[0]
 if(role)check(role.cr21b_roleid===row._cr21b_roleid_value&&text(role.cr21b_rolename),'native role template identity mismatch')
 const nativeDescription=text(row.cr21b_jobdescription),requirements=text(row.cr21b_jobrequirement)
 check(nativeDescription.length>100&&extractActiveDescription(requirements)?.length>80,'full native job description or requirements missing')
 const sections=[`<h2>Job Description</h2><pre>${escape(nativeDescription)}</pre>`,`<h2>Job Requirements</h2>${requirements}`]
 for(const [heading,key] of [['Primary Technology','cr21b_primarytechnologyrequired'],['Secondary Technology','cr21b_secondarytechnologyrequired'],['Experience','cr21b_minyearsofexperience'],['Number of Positions','cr21b_noofpositions']])if(row[key]!=null)sections.push(`<h2>${heading}</h2><p>${escape(row[key])}</p>`)
 if(role)for(const [heading,key] of [['Role','cr21b_rolename'],['Role Description','cr21b_roledescription'],['Role Responsibilities','cr21b_roleresponsibilty'],['Role Requirements','cr21b_rolerequirement']]){
  check(text(role[key]),'native role template criteria missing');sections.push(`<h2>${heading}</h2>${key==='cr21b_rolename'?escape(role[key]):role[key]}`)
 }
 const sourceDescription=sections.join('\n'),jobDescription=extractActiveDescription(sourceDescription),sourceUrl=new URL(career)
 sourceUrl.searchParams.set('jobId',expected.jobId);sourceUrl.hash='open-positions'
 const applyUrl='mailto:resumes@systechusa.com?subject='+encodeURIComponent(`Job Application for ${expected.title} – ${row.cr21b_id}`)
 return {...expected,company:'Systech Solutions',source,requisitionId:row.cr21b_id,...locationCountry(nativeDescription),sourceDescription,jobDescription,description:jobDescription,
  sourceUrl:sourceUrl.href,applyUrl,link:applyUrl,sourceDescriptionComplete:Boolean(role),nativeRoleTemplatePresent:Boolean(role),
  experienceRequired:String(row.cr21b_minyearsofexperience??''),sourceScopeComplete:false,lifecycleCleanupAllowed:false}
}
export const readSystechUsInventory=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true})
 check(JSON.stringify(activeHead(html).titles)===JSON.stringify(['US Job Openings | Systech Solutions'])&&doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='US Job Openings').length===1,'current US inventory identity missing')
 check(activeIframeDeclarations(html).length===0,'additional US recruitment frame unresolved')
 const client=one(doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&(n.raw||'').includes('function activateTab(tab)')),'current US role switch client missing')
 check(recruitmentProgramProfile(parse(client.raw,{ecmaVersion:'latest'}),null)==='7a79273294012d6801bf8224c44668d31d939b7d0d8b14231cb890374a1d478d','current US role switch program changed')
 const section=one(doc.nodes(n=>n.attrs.id==='jobDetails'),'active US details container missing'),raw=[]
 const rawWalk=n=>{if(typeof n!=='object'||!n)return;raw.push(n);(n.children||[]).forEach(rawWalk)};rawWalk(section)
 const items=doc.nodes(n=>doc.hasClass(n,'roleItem'))
 check(items.length>0&&items.length<=20,'current US role inventory missing or unbounded')
 return items.map(item=>{
  const tab=one(raw.filter(n=>n.attrs?.id===item.attrs['data-target']&&n.attrs.role==='tab'),'declared US role selector missing')
  const panel=one(raw.filter(n=>n.attrs?.id===tab.attrs['aria-controls']&&n.attrs.role==='tabpanel'),'declared US role panel missing')
  // The reviewed current click handler activates precisely this panel. Parse
  // its inner markup afresh; hidden descendants inside it remain inactive.
  const fragment=html.slice(panel.sourceOpenEnd,panel.sourceCloseStart),visible=readNativeDocument(fragment,{sourceRanges:true})
  const title=visible.text(one(visible.nodes(n=>n.tag==='h1'),'native US role title missing')),plain=visible.text(visible.nodes(n=>n.tag==='root')[0])
  check(title.startsWith(doc.text(one(doc.nodes(n=>doc.hasClass(n,'roleTitle'),item),'US role title missing'))),'US selected role identity mismatch')
  check(/Location: Glendale, CA/.test(plain)&&/throughout the US|within (?:the )?U\.S\.|United States/.test(plain),'US role work country not stated')
  const applyUrl=one(visible.nodes(n=>n.tag==='a'&&visible.text(n)==='Apply Now'),'native US role application missing').attrs.href
  check(applyUrl.startsWith('mailto:resumes@systechusa.com?subject='),'US role application changed')
  return {jobId:panel.attrs.id,title,source,company:'Systech Solutions',country:'United States',sourceNativeCountry:'United States',location:'Glendale, CA',
   countryEvidence:{kind:'native-us-role-work-travel-requirements'},sourceUrl:us+'#'+panel.attrs.id.replace('panel-',''),applyUrl,sourceDescription:fragment,jobDescription:extractActiveDescription(fragment),sourceDescriptionComplete:true}
 })
}
export const runCurrentSystechInventory=async(options={})=>{
 const observedAt=new Date(typeof options.now==='function'?options.now():new Date()).toISOString(),receipts=[],records=[],allowed=new Set([career,us]),allowedBodies=new Map(),roleCache=new Map()
 let listing=[],usRecords=[],nativeListingReadComplete=false
 const transport=createBoundedPublicCareerTransport({...options,source,allowedURL:(url,method,body)=>allowed.has(url)&&(method==='GET'&&[career,us].includes(url)||method==='POST'&&allowedBodies.get(url)?.has(body)),timeoutMs:options.sourceTimeoutMs??90000})
 const read=async(url,body,method='GET')=>{
  check(receipts.length<160,'current request bound reached')
  if(method==='POST'){allowed.add(url);if(!allowedBodies.has(url))allowedBodies.set(url,new Set());allowedBodies.get(url).add(body)}
  const value=method==='GET'?await transport.fetchText(url):await transport.fetchJson(url,{method:'POST',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body})})
  const raw=typeof value==='string'?value:JSON.stringify(value);receipts.push({requestedURL:url,method,requestBody:body??null,status:200,bodySHA256:hash(raw),bodyBytes:Buffer.byteLength(raw)});return value
 }
 const audit=()=>({source,observedAt,records:[...records,...usRecords],nativeApiRecordCount:listing.length,nativeUsRecordCount:usRecords.length,nativeExtractedRecordCount:records.length+usRecords.length,
  nativeListingReadComplete,unknownCountryCount:records.filter(r=>!r.country).length,missingRoleTemplateCount:records.filter(r=>!r.nativeRoleTemplatePresent).length,
  publicInventoryComplete:false,sourceScopeComplete:false,countryScopeComplete:false,lifecycleCleanupAllowed:false,currentIndiaRecordCount:records.filter(r=>r.country==='India'&&r.sourceDescriptionComplete).length,receipts})
 try{
  const client=readSystechClient(await read(career));listing=readList(await read(client.list,undefined,'POST'))
  for(const expected of listing){
   const payload=await read(client.detail,JSON.stringify({cr21b_id:expected.jobId}),'POST')
   check(Array.isArray(payload)&&payload.length===1&&guid(payload[0]._cr21b_roleid_value),'native detail/role identity missing')
   check(payload[0].cr21b_jobid===expected.jobId&&text(payload[0].cr21b_jobname)===expected.title,'native detail identity mismatch')
   const roleId=payload[0]._cr21b_roleid_value
   if(!roleCache.has(roleId))roleCache.set(roleId,await read(client.role,JSON.stringify({cr21b_id:roleId}),'POST'))
   records.push(readDetail(expected,payload,roleCache.get(roleId)))
  }
  usRecords=readSystechUsInventory(await read(us))
  const closingClient=readSystechClient(await read(career)),closing=readList(await read(client.list,undefined,'POST')),closingUs=readSystechUsInventory(await read(us))
  check(JSON.stringify(client)===JSON.stringify(closingClient)&&JSON.stringify(listing)===JSON.stringify(closing)&&JSON.stringify(usRecords)===JSON.stringify(closingUs),'closing public inventory changed')
  nativeListingReadComplete=true
  const jobs=records.filter(r=>r.country==='India'&&r.sourceDescriptionComplete).map(r=>({...r,scrapedAt:observedAt,sourceListingComplete:true,sourceDetailComplete:true}))
  const evidence=audit()
  if(!jobs.length)throw Object.assign(Error('[systechsolutions] Current native inventory extracted but no complete role has a verified India work country'),{code:'CURRENT_NATIVE_SCOPE_UNRESOLVED',failureKind:'coverage_gap',softFailure:true,abortRetries:true})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:career,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:receipts.length,
   reportedTotal:listing.length+usRecords.length,indiaFacetCount:jobs.length,verifiedAt:observedAt,reason:'current-native-detail-recovery-with-unknown-role-countries-and-missing-role-template'})
 }catch(error){error.nativeCollectionEvidence=audit();throw error}
 finally{transport.close()}
}
