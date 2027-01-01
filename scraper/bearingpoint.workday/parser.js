import {document,decode,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,oneNative,plainNativeHTML,nativeDate,readNativeJobPosting,nativePostingJobs} from '../../scraper-support/shared/nativeJobPosting.js'
export const SOURCE='bearingpoint',COMPANY='BearingPoint',ORIGIN='https://bearingpointindia.teamtailor.com',BOARD=ORIGIN+'/jobs'
export const CORPORATE='https://www.bearingpoint.com/en-in/careers/open-roles/?country=IN'
export const RECRUITMENT_PRIVACY=ORIGIN+'/privacy-policy'
const ensure=(v,m)=>requireNative(v,'BearingPoint: '+m),key=v=>norm(v).toLowerCase()
const relayBase='https://www.bearingpoint.com/en-in/careers/open-roles/job-offer-successfactors/'
const rolePattern=/^https:\/\/bearingpointindia\.teamtailor\.com\/jobs\/([1-9]\d{4,12})-([a-z0-9]+(?:-[a-z0-9]+)*)$/
const showMorePath='/jobs/show_more?page='
const elementChildren=node=>node.children.filter(child=>typeof child!=='string')
const meaningfulChildren=node=>node.children.filter(child=>typeof child!=='string'||child.trim())

function verifyRecruitmentPrivacy(html) {
 const doc=document(html)
 const og=(property,value)=>doc.nodes(node=>node.tag==='meta'&&node.attrs.property===property&&node.attrs.content===value).length===1
 const body=oneNative(doc.nodes(node=>node.tag==='main'),'recruitment privacy statement')
 const text=doc.text(body)
 ensure(og('og:url',RECRUITMENT_PRIVACY)&&og('og:site_name','BearingPoint India')
  && text.includes('BearingPoint India Private Limited (India) Recruitment Privacy Statement using Teamtailor AB')
  && text.includes('the applicant management system provided by Teamtailor AB')
  && doc.nodes(node=>node.tag==='a'&&node.attrs.href===CORPORATE,body).length
  && doc.nodes(node=>node.tag==='a'&&node.attrs.href==='mailto:privacy@bearingpoint.com',body).length,
 'Current Teamtailor recruitment controller or official careers link changed')
}

function readShowMore(doc,node,pageNumber,remaining) {
 const links=node?doc.nodes(child=>child.tag==='a',node):[]
 if(!remaining){ensure(links.length===0,'Unexpected continuation after the native total');return null}
 const link=oneNative(links,'native show-more control')
 const href=showMorePath+(pageNumber+1)
 ensure(link.attrs.href===href&&link.attrs['data-turbo-stream']==='true'
  && doc.text(link)==='Show '+remaining+' more','Unqualified native show-more destination or remaining count')
 return ORIGIN+href
}

function readTurboPage(html) {
 const doc=document(html)
 const streams=meaningfulChildren(doc.root)
 ensure(streams.length>=2&&streams.every(stream=>typeof stream!=='string'&&stream.tag==='turbo-stream'&&!stream.inactive
  && Object.keys(stream.attrs).length===2),'Unexpected native continuation envelope')
 const last=streams.at(-1)
 ensure(last.attrs.action==='update'&&last.attrs.target==='show_more_button','Missing native show-more update')
 const openTemplate=stream=>{
  const template=oneNative(meaningfulChildren(stream),'native stream template')
  ensure(template.tag==='template'&&Object.keys(template.attrs).length===0,'Unexpected native stream template')
  return document(doc.inner(template))
 }
 const update=openTemplate(last)
 const cards=streams.slice(0,-1).map(stream=>{
  ensure(stream.attrs.action==='append'&&stream.attrs.target==='jobs_list_container','Unexpected native job stream target')
  const fragment=openTemplate(stream)
  return {doc:fragment,card:oneNative(meaningfulChildren(fragment.root),'native appended role')}
 })
 return {cards,update}
}
export function readOffsetDate(value,options={}){
 if(typeof value!=='string'||!/[+-]\d{2}:\d{2}$/.test(value))return nativeDate(value,options)
 const m=/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?([+-])(\d{2}):(\d{2})$/.exec(value)
 ensure(m,'Unsupported native offset date')
 const hh=Number(m[5]),mm=Number(m[6]);ensure(hh<=14&&mm<60&&(hh<14||mm===0),'Impossible native timezone offset')
 const civil=m[1]+'T'+m[2]+'.'+(m[3]||'').padEnd(3,'0')+'Z',local=new Date(civil)
 ensure(Number.isFinite(+local)&&local.toISOString()===civil,'Impossible native calendar/time')
 const offset=(hh*60+mm)*60000*(m[4]==='+'?1:-1),instant=new Date(+local-offset)
 ensure(Number.isFinite(+instant)&&new Date(value).getTime()===+instant,'Native offset instant mismatch')
 return{raw:value,iso:instant.toISOString(),precision:m[3]?'millisecond':'second',exact:true}
}
function fields(doc){
 const dl=oneNative(doc.nodes(n=>n.tag==='dl'),'native role attributes'),nodes=dl.children.filter(n=>typeof n!=='string'&&['dt','dd'].includes(n.tag)),result=new Map()
 ensure(nodes.length>0&&nodes.length%2===0,'Native role attributes unavailable')
 for(let i=0;i<nodes.length;i+=2){ensure(nodes[i].tag==='dt'&&nodes[i+1].tag==='dd','Native attribute structure changed');const k=doc.text(nodes[i]);ensure(k&&!result.has(k),'Duplicate native attribute');result.set(k,doc.text(nodes[i+1]))}
 return result
}
export function createSourceConfig({now=()=>new Date().toISOString()}={}, {nativePrivacyFallback=false}={}){
 const current=Date.parse(now());ensure(Number.isFinite(current),'Invalid collection clock')
 let relayURL,relayID,officialRoleURL,initialPageSize,advertisedTotal,officialRoleSeen
 const allowedRoles=new Set(),allowedPages=new Map()
 const readCard=({doc,card},ids)=>{
  ensure(card.tag==='li'&&!card.inactive,'Unexpected native listing row')
  const anchor=oneNative(doc.nodes(n=>n.tag==='a',card),'native public role link'),href=anchor.attrs.href,match=rolePattern.exec(href||'')
  ensure(match&&!ids.has(match[1]),'Duplicate or foreign native role link');ids.add(match[1]);allowedRoles.add(href)
  const meta=oneNative(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'text-md')&&doc.hasClass(n,'mt-4'),card),'native card attributes')
  const values=elementChildren(meta).filter(n=>n.tag==='span'&&!n.inactive&&!doc.hasClass(n,'mx-[2px]')).map(n=>doc.text(n))
  ensure(values.length===3&&values.every(Boolean),'Native card location/department/remote state unavailable')
  const title=doc.text(anchor);ensure(title,'Native listing title unavailable')
  return{id:match[1],url:href,title,locations:[values[1]],countries:[],nativeDepartment:values[0],nativeRemoteStatus:values[2]}
 }
 const privacyHandoff={url:RECRUITMENT_PRIVACY,verify:verifyRecruitmentPrivacy}
 const config={source:SOURCE,companyName:COMPANY,boardURL:BOARD,
  recheckAllListingPages:true,allowPartialOnClosingFailure:true,
  ...(nativePrivacyFallback?{closingHandoffs:[privacyHandoff]}:{}),
  expectedContentType:url=>allowedPages.has(url)?'text/vnd.turbo-stream.html':'text/html',
  sameReadIdentity(from,to){return from===to||from===relayURL&&to===relayURL+'&country=IN'},
  validateURL(value){
   if(value===CORPORATE||value===BOARD||nativePrivacyFallback&&value===RECRUITMENT_PRIVACY
    ||relayURL&&(value===relayURL||value===relayURL+'&country=IN')||allowedRoles.has(value)||allowedPages.has(value))return
   ensure(false,'Unqualified public endpoint')
  },
  handoffs:nativePrivacyFallback?[privacyHandoff]:[
   {url:CORPORATE,verify(html){
    const doc=document(html),urls=[...new Set(doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').map(n=>new URL(n.attrs.href,CORPORATE).href).filter(u=>u.startsWith(relayBase+'?id=T')&&/^T[1-9]\d{4,12}$/.test(new URL(u).searchParams.get('id')||'')&&new URL(u).searchParams.size===1))]
    ensure(urls.length>0,'Current official India role links missing');relayURL=urls[0];relayID=new URL(relayURL).searchParams.get('id').slice(1)
   }},
   {get url(){return relayURL},verify(html){
    const doc=document(html),links=[...new Set(doc.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string'&&n.attrs.href.startsWith(ORIGIN+'/jobs/'+relayID+'-')).map(n=>n.attrs.href))]
    ensure(links.length===1&&links[0].endsWith('/applications/new'),'Current official-to-native job handoff missing')
    officialRoleURL=links[0].slice(0,-'/applications/new'.length);ensure(rolePattern.exec(officialRoleURL)?.[1]===relayID,'Native handoff changes public job identity')
   }},
  ],
  parseListing(html,url){
   let pageNumber,cards,nextURL
   if(url===BOARD){
    pageNumber=1
    officialRoleSeen=false
    const doc=document(html),frames=doc.nodes(n=>n.tag==='turbo-frame'&&n.attrs.id==='jobs_list')
    ensure(frames.length===1&&!frames[0].attrs.src,'Native listing frame unavailable')
    const frame=frames[0],container=oneNative(doc.nodes(n=>n.tag==='ul'&&n.attrs.id==='jobs_list_container',frame),'native jobs container')
    const count=oneNative(doc.nodes(n=>n.tag==='h2'&&/^\d+ jobs?$/.test(doc.text(n)),frame),'native reported total')
    advertisedTotal=Number(doc.text(count).split(' ')[0])
    ensure(Number.isSafeInteger(advertisedTotal)&&advertisedTotal>=0&&advertisedTotal<=1000,'Native listing bound')
    ensure(!doc.nodes(n=>(n.attrs.rel||'').split(/\s+/).includes('next')||n.attrs['data-controller']?.includes('load-more')
     ||n.tag==='turbo-frame'&&n.attrs.src,frame).length,'Unexpected pagination outside the native show-more control')
    cards=meaningfulChildren(container).map(card=>({doc,card}))
    ensure(cards.length<=advertisedTotal&&(cards.length>0||advertisedTotal===0),'Native starting page does not match displayed total')
    initialPageSize=cards.length||1
    const controls=doc.nodes(node=>node.attrs.id==='show_more_button',frame)
    ensure(controls.length<=1,'Duplicate native show-more controls')
    nextURL=readShowMore(doc,controls[0],pageNumber,advertisedTotal-cards.length)
   }else{
    pageNumber=allowedPages.get(url)
    ensure(pageNumber>=2&&initialPageSize>0,'Unqualified native continuation page')
    const remaining=advertisedTotal-(pageNumber-1)*initialPageSize
    const stream=readTurboPage(html)
    cards=stream.cards
    ensure(remaining>0&&cards.length===Math.min(remaining,initialPageSize),'Native continuation count does not match displayed total')
    nextURL=readShowMore(stream.update,stream.update.root,pageNumber,remaining-cards.length)
    if(!nextURL)ensure(meaningfulChildren(stream.update.root).length===0,'Unexpected markup in terminal show-more update')
   }
   if(nextURL) allowedPages.set(nextURL,pageNumber+1)
   const ids=new Set(),records=cards.map(card=>readCard(card,ids))
   if(!nativePrivacyFallback){
    officialRoleSeen||=records.some(row=>row.url===officialRoleURL)
    ensure(nextURL||advertisedTotal===0||officialRoleSeen,'Current official/native job identity does not reconcile')
   }
   return{pageNumber,lastPage:Math.max(1,Math.ceil(advertisedTotal/initialPageSize)),reportedTotal:advertisedTotal,
    observedRows:records.length,records,nextURL,terminationKnown:!nextURL}
  },
  pageFingerprint:p=>JSON.stringify({total:p.reportedTotal,page:p.pageNumber,last:p.lastPage,next:p.nextURL,records:p.records}),
  candidateForIndia:()=>true,
  isCompleteIndiaScope(result){
   return result.nativeReportedTotal>0&&result.exclusions.length===0
    && (nativePrivacyFallback||result.listingRecords.some(row=>row.url===officialRoleURL))
  },
  identifierName:'BearingPoint India',requireSchemaIdentifier:true,acceptedHiringOrganizations:['BearingPoint India'],
  visibleTitle(doc){const titles=[...new Set(doc.nodes(n=>n.tag==='h1').map(n=>doc.text(n)))];return oneNative(titles,'native visible title')},
  rolePageText(doc){return doc.text(oneNative(doc.nodes(n=>n.tag==='main'&&n.attrs.id==='main-content'),'native role main'))},
  visibleDescriptionHTML(doc){return doc.inner(oneNative(doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'prose')&&n.attrs['data-controller']==='careersite--responsive-video'),'native role description'))},
  compareDescriptions:(visible,schema)=>plainNativeHTML(visible).replace(/\s+/g,'')===plainNativeHTML(decode(schema)).replace(/\s+/g,''),
  visibleLocations(doc){const f=fields(doc),location=f.get('Location');ensure(location&&!f.has('Locations'),'Native role location unavailable');return[location]},
  readNativeDate:readOffsetDate,
  applicationEvidence(doc,posting,row){
   const main=oneNative(doc.nodes(n=>n.tag==='main'&&n.attrs.id==='main-content'),'native role main'),url=main.attrs['data-careersite--jobs--form-overlay-job-application-url-value']
   ensure(main.attrs['data-careersite--jobs--form-overlay-job-id-value']===row.id&&url===row.url+'/applications/new','Native application/public job identity mismatch')
   ensure(doc.nodes(n=>['a','button'].includes(n.tag)&&doc.text(n)==='Apply for this job',main).length>0,'Native application action unavailable')
   return{nativeApplicationURL:url,internalEmployeeBoardLinks:[]}
  },
  parseDetail(html,row){
   const fact=readNativeJobPosting(html,row,config),doc=document(html),f=fields(doc)
   ensure(fact.nativeHiringOrganization.sameAs===ORIGIN,'Native employer origin mismatch')
   ensure(fact.nativeCountryAddresses.every(a=>row.locations.some(l=>key(l)===key(a.raw.addressLocality))),'Native visible/schema locality mismatch')
   ensure(fact.nativePostedDate.iso&&Date.parse(fact.nativePostedDate.iso)<=current,'Future native publication date')
   ensure(f.get('Department')===row.nativeDepartment&&f.get('Remote status')===row.nativeRemoteStatus,'Native role/card attributes mismatch')
   return{...fact,nativeDepartment:f.get('Department'),nativeRemoteStatus:f.get('Remote status'),nativeRoleAttributes:Object.fromEntries(f)}
  },
  projectJobs(result,c){
   result.employerBinding=nativePrivacyFallback?'teamtailor-recruitment-privacy-statement':'official-india-role-relay'
   if(nativePrivacyFallback)result.corporateCareersStatus=503
   return nativePostingJobs(result,c).map(job=>({...job,locations:[...new Set(job.nativeFacts.nativeCountryAddresses.filter(a=>a.country==='India').map(a=>[a.raw.addressLocality,'India'].join(', ')))],remoteStatus:{Hybrid:'Hybrid','Fully remote':'Remote','No remote work':'On-site',Onsite:'On-site','On-site':'On-site'}[job.nativeFacts.nativeRemoteStatus]||null,nativeRemoteStatus:job.nativeFacts.nativeRemoteStatus,nativeDepartment:job.nativeFacts.nativeDepartment}))
  },
 }
 return config
}
