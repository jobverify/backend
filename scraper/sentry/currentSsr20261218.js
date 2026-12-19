import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {activeHead,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createPublishingGapAtsScraper} from '../../scraper-support/utils/publishingGapAts.js'
import {NATIVE_API_URL,check,digest,norm,ownCountries,reviewDescription} from './native.js'

const C='https://sentry.io/careers/'
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/
const rolePath=/^\/careers\/([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\/$/
// Whole, unexecuted modules from the declared SSR release. The teams module
// reads existing data-job-row attributes and applies the imported pure filter;
// neither program acquires, replaces, or paginates the native inventory.
const programs=[
 ['https://sentry.io/_astro/careers-filters.5z52o5gf.js?dpl=dpl_HRRiSbk3Ry9moCNWqe7pknWeKSvg','1bedb7a4e1cbf64f861c65a1149e7b4f5660af0873c77d11ab0cfd8ef0984775'],
 ['https://sentry.io/_astro/careers-teams.astro_astro_type_script_index_0_lang.Bxhs6bkH.js?dpl=dpl_HRRiSbk3Ry9moCNWqe7pknWeKSvg','16ccb708202c2e306fe438e2ceab2633e45c2830135698de704c2f3992cd3ac1'],
]
const descendants=node=>[node,...node.children.filter(n=>typeof n!=='string').flatMap(descendants)]
const everyNode=doc=>doc.nodes(n=>n.tag==='root').flatMap(descendants)
const children=node=>node.children.filter(n=>typeof n!=='string')
const has=(node,key)=>Object.hasOwn(node.attrs,key)
const classHas=(node,value)=>(node.attrs.class??'').split(/\s+/).includes(value)
const contextProfile=JSON.parse(readFileSync(new URL('./currentSsrContext20261218.json',import.meta.url),'utf8'))
const sha=value=>createHash('sha256').update(value).digest('hex')
// This finite declaration context covers the saved SSR release, including
// non-recruiting layout declarations. Inline code is inspected and hashed,
// never executed. External layout URLs qualify declarations only: their
// unobserved response bodies do not establish inventory completeness.
function declarationContext(all,kind){
 check(!all.some(n=>Object.keys(n.attrs).some(k=>/^on/i.test(k))
  ||n.tag==='meta'&&(n.attrs['http-equiv']??'').toLowerCase()==='refresh'
  ||['href','src','action','formaction'].some(k=>/^\s*(?:javascript|vbscript):/i.test(n.attrs[k]??''))),
 'current SSR active recruiting declaration context changed')
 const programmes=all.filter(n=>n.tag==='script').map(n=>{
  check(/^[A-Za-z0-9]{32}$/.test(n.attrs.nonce??''),'current SSR programme nonce context changed')
  const attrs={...n.attrs};delete attrs.nonce
  return{attrs,inert:Boolean(n.inert),...(n.attrs.type==='application/ld+json'?{dataOnly:true}:{sha256:sha(n.raw??'')})}
 })
 const surfaces=all.filter(n=>['iframe','object','embed','form','astro-island'].includes(n.tag))
  .map(n=>({tag:n.tag,attrs:n.attrs,inert:Boolean(n.inert),sha256:sha(n.raw??'')}))
 const context={programmes,surfaces}
 check(digest(context)===digest(contextProfile[kind]),'current SSR reviewed programme or recruiting declaration context changed')
 return context
}
function document(html,url,title){
 const raw=readNativeDocument(html),all=everyNode(raw),doc=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
 const canonical=all.filter(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 check(head.titles.length===1&&head.titles[0]===title&&canonical.length===1&&!canonical[0].inert&&canonical[0].attrs.href===url
  &&head.metas.filter(m=>m.property==='og:url').length===1&&head.metas.some(m=>m.property==='og:url'&&m.content===url)
  &&!all.some(n=>n.tag==='base'&&n.attrs.href),'current SSR canonical employer identity changed')
 const context=declarationContext(all,url===C?'inventory':'role')
 return{doc,all,context}
}
export function readCurrentSsrInventory(html){
 const{doc,all}=document(html,C,'Careers at Sentry | Sentry')
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Why would anyone work here?').length===1,'current SSR employer heading changed')
 const roots=doc.nodes(n=>n.tag==='div'&&has(n,'data-teams')&&!has(n,'data-job-row'))
 const forms=doc.nodes(n=>n.tag==='form'&&has(n,'data-teams-filters'))
 check(roots.length===1&&forms.length===1,'current SSR unfiltered recruiting root changed')
 const inputs=descendants(forms[0]).filter(n=>n.tag==='input')
 check(inputs.filter(n=>n.attrs.type==='search'&&n.attrs.name==='q').length===1
  &&inputs.every(n=>!has(n,'checked')&&!has(n,'disabled')&&(n.attrs.type!=='search'||!norm(n.attrs.value)))
  &&!descendants(forms[0]).some(n=>n.tag==='option'&&has(n,'selected')),'current SSR active filtering changed')
 const declared=all.filter(n=>n.tag==='script'&&(n.attrs.src??'').includes('/careers-teams.'))
 check(declared.length===1&&!declared[0].inert&&declared[0].attrs.type==='module'
  &&new URL(declared[0].attrs.src,C).href===programs[1][0],'current SSR declared filtering client changed')
 const visible=descendants(roots[0]).filter(n=>has(n,'data-job-row')&&!n.inert)
 check(visible.length>0&&visible.length<=500&&visible.length===all.filter(n=>has(n,'data-job-row')).length,'current SSR hidden, empty or oversized row inventory')
 const rows=[]
 for(const node of visible){
  const parts=children(node),links=descendants(node).filter(n=>n.tag==='a'),path=links[0]?.attrs.href,match=path?.match(rolePath)
  const title=links[0]&&doc.text(links[0]),location=parts[2]&&doc.text(parts[2]),locations=(node.attrs['data-location']??'').split('|')
  check(node.tag==='li'&&parts.length===4&&parts.slice(0,3).every(n=>n.tag==='p')&&parts[3].tag==='a'
   &&match&&links.length===2&&links[1]===parts[3]&&links[1].attrs.href===path&&links[1].attrs['data-link-href']===path
   &&title&&doc.text(parts[0])===title&&doc.text(links[1])==='Apply'
   &&links[1].attrs['aria-label']===`View role and apply: ${title}, ${location}`
   &&locations.every(Boolean)&&location===locations.map(v=>v==='Remote'?'Remote open':v).join(', ')
   &&norm(node.attrs['data-department'])&&!descendants(node).some(n=>n.inert||Object.keys(n.attrs).some(k=>/^on/i.test(k)))
   &&doc.text(node)===norm([title,doc.text(parts[1]),location,'Apply'].join(' ')),'current SSR role identity, full visible row or worksite changed')
  rows.push({id:match[1],title,location,locations,compensation:doc.text(parts[1]),department:node.attrs['data-department'],team:node.attrs['data-teams'],tools:node.attrs['data-tools'],search:node.attrs['data-search'],url:new URL(path,C).href})
 }
 check(new Set(rows.map(r=>r.id)).size===rows.length
  &&all.filter(n=>n.tag==='a'&&rolePath.test(n.attrs.href??'')).length===rows.length*2,'current SSR duplicate or additional role identity')
 return{rows,programs:programs.map(([url,sha256])=>({url,sha256})),unfiltered:true}
}
// These display aliases reconcile identities only. They never establish a
// country; the source's complete native geography stays separately qualified.
const displayAlias=new Map([['New York City, New York','New York City'],['San Francisco, California','San Francisco'],['Toronto, Ontario, Canada','Toronto'],['Vienna, Vienna, Austria','Vienna'],['Vienna, Austria','Vienna']])
// Only this pair is evidenced by the current captured own-role/native record.
// Matching unknown strings do not qualify a new employment-type convention.
const employmentTypeLabels=new Map([['FullTime','Full time']])
function reconcile(corporate,payload){
 check(payload?.apiVersion==='1'&&Array.isArray(payload.jobs)&&payload.jobs.length===corporate.rows.length,'current SSR native inventory count/envelope changed')
 const rows=new Map(corporate.rows.map(r=>[r.id,r])),seen=new Set(),issues=[]
 for(const record of payload.jobs){
  const row=rows.get(record?.id)
  check(row&&uuid.test(record.id)&&!seen.has(record.id)&&record.isListed===true&&norm(record.title)===row.title
   &&record.jobUrl===`https://jobs.ashbyhq.com/sentry/${record.id}`&&record.applyUrl===record.jobUrl+'/application'
   &&typeof record.descriptionHtml==='string'&&Array.isArray(record.secondaryLocations),'current SSR native employer, role or publication identity changed')
  seen.add(record.id)
  const locations=[record.location,...record.secondaryLocations.map(v=>v.location)].map(v=>displayAlias.get(norm(v))??norm(v))
  const authored=row.locations.filter(v=>v!=='Remote')
  if(digest(locations)!==digest(authored)||row.locations.includes('Remote')&&record.isRemote!==true)issues.push({id:record.id,reason:'corporate-native-worksite-label-disagreement'})
  if(row.locations.includes('Remote'))issues.push({id:record.id,reason:'corporate-open-remote-country-scope-unqualified'})
  if(!reviewDescription(record.descriptionHtml))issues.push({id:record.id,reason:'native-full-description-unqualified'})
 }
 return issues
}
function ownRole(html,row,record){
 const{doc,all,context}=document(html,row.url,`${row.title} - Careers at Sentry | Sentry`)
 const h1=doc.nodes(n=>n.tag==='h1'),articles=doc.nodes(n=>n.tag==='article'),apply=all.filter(n=>n.tag==='a'&&(n.attrs.href??'').includes('ashbyhq.com'))
 check(h1.length===1&&doc.text(h1[0])===row.title&&articles.length===1&&apply.length===2
  &&apply.every(n=>!n.inert&&n.attrs.href===`https://jobs.ashbyhq.com/sentry/${row.id}/application`
   &&n.attrs['data-link-href']===n.attrs.href&&doc.text(n)==='Apply for this role'),'current SSR own-role employer, identity or application handoff changed')
 const bodies=doc.nodes(n=>n.tag==='body')
 check(bodies.length===1&&!/\b(?:(?:this\s+)?(?:job|position|role|requisition)\s+(?:(?:is|has been)\s+)?(?:no longer (?:available|active)|closed|filled)|(?:we are\s+)?no longer accepting applications|applications (?:are|have been) closed)\b/i.test(doc.text(bodies[0])),
 'current SSR own-role publication is closed or unqualified')
 const headers=doc.nodes(n=>n.tag==='section'&&n.attrs['aria-labelledby']==='role-title')
 check(headers.length===1&&descendants(headers[0]).includes(h1[0]),'current SSR own-role header scope changed')
 const labels=descendants(headers[0]).filter(n=>n.tag==='p'&&!n.inert),labelParts=labels[0]&&children(labels[0])
 check(labels.length===1&&labelParts.length===2&&labelParts.every(n=>n.tag==='span'&&!n.inert)
  &&doc.text(labelParts[1])===row.department,'current SSR own-role header department or worksite changed')
 const location=doc.text(labelParts[0]),department=doc.text(labelParts[1])
 check((displayAlias.get(location)??location)===row.locations.filter(v=>v!=='Remote').join(', ')
  &&doc.text(headers[0])===norm(['Back to open roles',row.title,location,department].join(' ')),
 'current SSR own-role header worksite disagrees with corporate inventory')
 const sidebars=doc.nodes(n=>n.tag==='aside'&&n.attrs['aria-label']==='About this role')
 const lists=sidebars[0]&&descendants(sidebars[0]).filter(n=>n.tag==='dl'&&!n.inert)
 check(sidebars.length===1&&lists.length===1,'current SSR own-role header metadata scope changed')
 const metadata=children(lists[0]).map(n=>{
  const parts=children(n)
  check(n.tag==='div'&&parts.length===2&&parts[0].tag==='dt'&&parts[1].tag==='dd'
   &&descendants(n).every(n=>!n.inert&&!n.nativeTagUnqualified)
   &&doc.text(n)===norm(parts.map(n=>doc.text(n)).join(' ')),'current SSR own-role header metadata changed')
  return{label:doc.text(parts[0]),value:doc.text(parts[1])}
 })
 check(digest(metadata.map(m=>m.label))===digest(['Location','Employment type','Department','Compensation'])
  &&metadata[0].value===location&&metadata[2].value===department&&metadata.every(m=>m.value),
 'current SSR own-role header or sidebar worksite changed')
 if(record)check(location===norm([record.location,...record.secondaryLocations.map(v=>v.location)].join(', ')),
  'current SSR own-role full header/native worksite disagree')
 const employmentType={authored:metadata[1].value,native:record?.employmentType??null}
 if(record)check(employmentTypeLabels.has(employmentType.native)
  &&employmentTypeLabels.get(employmentType.native)===employmentType.authored,
 'current SSR own-role/native employment type disagrees or is unreviewed')
 const parts=children(articles[0]),rawArticle=all.find(n=>n.tag==='article')
 check(parts.length===3&&parts.slice(0,2).every(n=>n.tag==='div'&&classHas(n,'prose-job'))
  &&parts[2].tag==='div'&&doc.text(parts[2])==='Apply for this role Browse open roles'
  &&descendants(rawArticle).every(n=>!n.inert&&!n.nativeTagUnqualified)
  &&doc.text(articles[0])===norm(parts.map(n=>doc.text(n)).join(' ')),'current SSR own-role full authored criteria scope changed')
 const description=parts.slice(0,2).map(n=>doc.text(n)).join(' ')
 check(description.length>100,'current SSR own-role criteria missing')
 if(record)check(reviewDescription(record.descriptionHtml)&&description===extractActiveDescription(record.descriptionHtml),'current SSR own-role/native full criteria disagree')
 return{id:row.id,url:row.url,title:row.title,location,department,metadata,employmentType,context,description,applicationUrl:apply[0].attrs.href}
}
async function boundedAudit(callback,audit,signal){
 if(typeof callback!=='function')return
 signal.throwIfAborted()
 let listener
 try{await Promise.race([Promise.resolve().then(()=>callback(structuredClone(audit))),new Promise((_,reject)=>{listener=()=>reject(signal.reason);signal.addEventListener('abort',listener,{once:true})})])}
 finally{signal.removeEventListener('abort',listener)}
 signal.throwIfAborted()
}
export async function runCurrentSsr({initial,request,signal,checkpoint,receipts,maxJobs,now,onAudit}){
 const corporate=readCurrentSsrInventory(initial)
 for(const[url,sha256]of programs)check(createHash('sha256').update(await request(url)).digest('hex')===sha256,'current SSR whole filter program changed')
 const first=corporate.rows[0],openingRoleHTML=await request(first.url)
 ownRole(openingRoleHTML,first)
 const payload=await request(NATIVE_API_URL,true),issues=reconcile(corporate,payload),byId=new Map(payload.jobs.map(r=>[r.id,r]))
 const binding=ownRole(openingRoleHTML,first,byId.get(first.id))
 const unresolvedCountryRoleIds=payload.jobs.filter(r=>!ownCountries(r).known).map(r=>r.id)
 const candidates=payload.jobs.filter(r=>{const country=ownCountries(r);return country.known&&country.india})
 const qualified=[]
 for(const record of candidates){
  const row=corporate.rows.find(r=>r.id===record.id)
  if(issues.some(i=>i.id===record.id)||!row.locations.some(v=>/\bIndia\b/i.test(v))){issues.push({id:record.id,reason:'corporate-typed-India-worksite-unqualified'});continue}
  const html=record.id===first.id?openingRoleHTML:await request(row.url)
  qualified.push({id:record.id,criteria:ownRole(html,row,record)})
 }
 const closingBinding=ownRole(await request(first.url),first,byId.get(first.id))
 for(const q of qualified.filter(q=>q.id!==first.id)){
  const row=corporate.rows.find(r=>r.id===q.id)
  check(digest(ownRole(await request(row.url),row,byId.get(q.id)))===digest(q.criteria),'current SSR closing full role criteria changed')
 }
 for(const[url,sha256]of programs)check(createHash('sha256').update(await request(url)).digest('hex')===sha256,'current SSR closing filter program changed')
 const closingCorporate=readCurrentSsrInventory(await request(C)),closingPayload=await request(NATIVE_API_URL,true)
 reconcile(closingCorporate,closingPayload)
 check(digest(corporate)===digest(closingCorporate)&&digest(payload)===digest(closingPayload)&&digest(binding)===digest(closingBinding),'current SSR closing full inventory or criteria changed')
 const inner=await createPublishingGapAtsScraper({source:'sentry',companyName:'Sentry',atsPlatform:'ashby',boardToken:'sentry',companyCareerPage:C,sourceScopeComplete:false}).run({signal,fetchJson:async url=>{check(url===NATIVE_API_URL,'current SSR unexpected native endpoint');return payload}})
 const ids=new Set(qualified.map(q=>q.id)),selected=inner.filter(job=>ids.has(job.jobId))
 check(maxJobs==null||maxJobs===Infinity||Number.isSafeInteger(maxJobs)&&maxJobs>=0,'current SSR invalid caller job cap')
 const jobs=(maxJobs!=null&&maxJobs!==Infinity?selected.slice(0,maxJobs):selected).map(job=>({...job,sourceNativeListingRecord:byId.get(job.jobId),sourceNativeCorporateRole:corporate.rows.find(r=>r.id===job.jobId),sourceDetailComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false}))
 const verifiedAt=typeof now==='function'?now():now??new Date().toISOString()
 const audit={source:'sentry',recordKind:'vacancy-rows',observedRecordCount:payload.jobs.length,observedVacancyCount:payload.jobs.length,
  sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,closingInventoryAndCriteriaMatch:true,
  nativeRecords:payload.jobs,opening:{corporate,payload,binding},closing:{corporate:closingCorporate,payload:closingPayload,binding:closingBinding},
  unresolvedCountryRoleIds,qualificationIssues:issues,qualifiedRoleCriteria:qualified,receipts,verifiedAt}
 checkpoint()
 await boundedAudit(onAudit,audit,signal)
 checkpoint()
 attachSourceObservationEvidence(jobs,audit)
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:'discovery-only',surface:C,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,
  pagesFetched:receipts.length,reportedTotal:payload.jobs.length,indiaFacetCount:null,verifiedAt,
  reason:'current-declared-SSR-rows-and-Ashby-full-records-reconciled-at-closing;whole-source-scope-unproved;unresolved-own-native-country:'+unresolvedCountryRoleIds.join(',')})
}
