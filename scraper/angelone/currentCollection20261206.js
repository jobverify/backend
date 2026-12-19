import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {activeHead,readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {parseBoundedProgram} from '../../scraper-support/utils/remoteScriptData.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readAngelFlightRows} from './currentNative.js'

const CAREERS='https://www.angelone.in/careers',ATS='https://angelone.mynexthire.com'
const GLOBAL=ATS+'/employer/ui/js/wow/wow-global-classes.js'
const INTEGRATION=ATS+'/employer/ui/js/jobboard/careers-integration.js'
const BOARD=ATS+'/employer/jobs/careers',CLIENT=ATS+'/employer/ui/js/jobboard/careers.js'
const TENANT=ATS+'/employer/jobboard/details_by_shortname/get/angelone/'
const LIST=ATS+'/employer/careers/reqlist/get'
const DETAIL='https://angelone.prod.in1.mynexthire.io/d17/careers/requisition/object'
const LIST_INPUT={source:'careers',code:'',filterByBuId:-1}
const detailInput=reqId=>({source:'careers',id:'',code:'',reqId:String(reqId)})
const SHA=new Map([[GLOBAL,'7d66e8fca26bcdefb63acfff34c9ed457946ff85075d855bffee8821f56ebbec'],[INTEGRATION,'7bacc6be6c1f5c54094b8d46c8f59c5f28155c83c61276a0467cafa974954b6e'],[CLIENT,'836d47a31262474603344275d85bf0f11a1830e3ffb63b07c1e701e8c41ce64b']])
// The Dec18 public client retains the read-only native contracts and adds
// Quill list rendering through its actively declared encoder dependency.
const CURRENT_CLIENT_SHA='a95629d430160b246e4a7194f90bc1979e099df93230eeccb3d3342ce0ff90d5'
const ENCODER=ATS+'/employer/ui/js/wowjsons/encoder.js'
const ENCODER_SHA='bc535028f29f66d34b744894cb709099be52519bb83b5188fac1a1f4936f943e'
const BRAND_IMAGE_SHA='edbf6eabd7fc31e2a8f200edde39f49c1f7ae75b89efe4fcc8a39635caf268d4'
const RENDERER='8e69acc144a69a1d08c279faf3f50165d5612771937239e44317acf6138237a5'
const GEOGRAPHY=Object.freeze({city:'Bengaluru',aliases:['Bangalore'],country:'India',sourceUrl:'https://bengaluruurban.nic.in/en/',authority:'District Bengaluru Urban, Government of Karnataka',reviewedAt:'2026-12-06'})
const sha=value=>createHash('sha256').update(value).digest('hex')
const plain=value=>JSON.parse(JSON.stringify(value))
const same=(a,b)=>equal(plain(a),plain(b))
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('angelone current collection: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const one=(values,label)=>{need(values.length===1,'unique '+label);return values[0]}
const walk=(value,visit)=>{if(!value||typeof value!=='object')return;visit(value);for(const child of Object.values(value))walk(child,visit)}
const descendants=(node,predicate)=>node.inert?[]:[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child!=='string').flatMap(child=>descendants(child,predicate))]
const ownURL=id=>ATS+'/employer/jobs?src=careers&p='+Buffer.from(JSON.stringify({pageType:'jd',cvSource:'careers',reqId:String(id),requester:{id:'',code:'',name:''},page:'careers',bufilter:-1,customFields:[]})).toString('base64')

export function readCurrentAngelCollectionPanel(html){
 need(equal(activeHead(html).titles,['Angel One Careers | Explore Job Openings & Vacancies']),'employer page title changed')
 const doc=readNativeDocument(html),canonical=one(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'corporate canonical')
 need(canonical.attrs.href===CAREERS,'employer canonical changed')
 const section=one(doc.nodes(n=>n.tag==='section'&&n.attrs.id==='jobs'),'active jobs section')
 const frames=[]
 for(const script of doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.trim().startsWith('self.__next_f.push'))){
  const type=script.attrs.type??''
  if(type&&!/^(?:text|application)\/javascript$/.test(type)){
   const prefix=type.match(/^([a-f\d]{8,64}-)text\/javascript$/i)
   need(prefix&&doc.nodes(n=>n.tag==='script'&&n.attrs.src==='/cdn-cgi/scripts/7d0fa10a/cloudflare-static/rocket-loader.min.js'&&n.attrs['data-cf-settings']?.startsWith(prefix[1]+'|')).length===1,'published Flight script binding changed')
  }
  const program=parseBoundedProgram(script.raw),e=program.body[0]?.expression,c=e?.callee,a=e?.arguments?.[0]
  need(program.body.length===1&&e?.type==='CallExpression'&&!e.optional&&c?.type==='MemberExpression'&&!c.computed&&c.property.name==='push'&&c.object.type==='MemberExpression'&&!c.object.computed&&c.object.object.name==='self'&&c.object.property.name==='__next_f'&&e.arguments.length===1&&a?.type==='ArrayExpression'&&a.elements.length===2&&a.elements[0]?.value===1&&typeof a.elements[1]?.value==='string','literal Flight data frame changed')
  frames.push(a.elements[1].value)
 }
 need(frames.length>0&&frames.length<=100,'bounded Flight frames missing')
 const {records,controls}=readAngelFlightRows(frames.join('')),route=records.get('0')?.value
 need(route&&same(route.c,['','careers'])&&route.q==='','unfiltered route binding changed')
 const visited=new Set(),panels=[]
 const visit=value=>{
  if(typeof value==='string'){const ref=value.match(/^\$(?:L|Q)?([a-f\d]+)$/i);if(ref&&!visited.has(ref[1])){visited.add(ref[1]);const row=records.get(ref[1]);if(row?.kind==='model')visit(row.value)}return}
  if(!value||typeof value!=='object')return
  if(Array.isArray(value)&&value[0]==='$'&&typeof value[1]==='string'&&value[1].startsWith('$L')&&Object.hasOwn(value[3]??{},'jobs')){
   const dependency=records.get(value[1].slice(2));need(dependency?.kind==='import','jobs import missing')
   if(dependency.value[0]===30808)panels.push({props:value[3],dependency:dependency.value})
  }
  for(const child of Object.values(value))visit(child)
 }
 visit(route.t)
 const {props,dependency}=one(panels,'route-owned current renderer')
 need(Array.isArray(props.jobs)&&props.jobs.length<=500&&props.unavailable===false,'native roles unavailable or outside collection bound')
 need(Array.isArray(dependency[1])&&dependency[2]==='default','current renderer dependency changed')
 const assets=dependency[1].filter((_,i)=>i%2===1).map(v=>typeof v==='string'&&v.startsWith('$')?records.get(v.slice(1))?.value:v).filter(v=>typeof v==='string'&&/^static\/chunks\/app\/\(organic\)\/careers\/page-[a-f\d]+\.js$/.test(v))
 const assetUrl='https://www.angelone.in/_next/'+one(assets,'native renderer asset'),roles=plain(props.jobs)
 need(doc.nodes(n=>n.tag==='script'&&[assetUrl,new URL(assetUrl).pathname].includes(n.attrs.src)).length===1,'declared current renderer script missing')
 need(new Set(roles.map(row=>row.reqId)).size===roles.length,'duplicate native role ids')
 for(const row of roles){
  need(Number.isSafeInteger(row.reqId)&&row.reqId>0&&row.statusId===3&&typeof row.reqTitle==='string'&&row.reqTitle.trim(),'current native role identity/status changed')
  const ref=typeof row.jdDisplay==='string'&&row.jdDisplay.match(/^\$([a-f\d]+)$/i)
  if(ref){const record=records.get(ref[1]);need(record?.kind==='text','native description Flight text reference missing');row.jdDisplay=record.value}
 }
 // The reviewed client hides titles containing "remote" and initially renders
 // ten cards. Its complete input is reconciled with the unfiltered ATS list.
 const visible=roles.filter(row=>!/remote/i.test(row.reqTitle)),cards=descendants(section,n=>n.tag==='article')
 need(cards.length===Math.min(10,visible.length),'native visible card count changed')
 need(new RegExp('\\b'+visible.length+' open positions?\\b').test(doc.text(section)),'native rendered total changed')
 for(const [index,card]of cards.entries()){
  const row=visible[index],link=one(descendants(card,n=>n.tag==='a'),'native card link')
  need(link.attrs.href===ownURL(row.reqId)&&link.attrs['aria-label']==='Apply for '+row.reqTitle&&doc.text(card).includes(row.reqTitle),'native card identity/link changed')
 }
 return{roles,assetUrl,controls,renderedTotal:visible.length,corporateTitleFilter:'remote',clientPaginationPageSize:10}
}

function verifyRenderer(script){
 const modules=[];walk(parseBoundedProgram(script),node=>{if(node.type==='Property'&&(node.key?.value===30808||node.key?.name==='30808'))modules.push(node.value)})
 const module=one(modules,'native renderer module')
 need(sha(JSON.stringify(module,(k,v)=>['start','end','raw'].includes(k)?undefined:v))===RENDERER,'current renderer program changed')
}

function verifyWrapper(html){
 const doc=readNativeDocument(html)
 need(equal(activeHead(html).titles,['Careers Page by myNextHire.com!']),'native detail wrapper title changed')
 for(const url of[GLOBAL,INTEGRATION])need(doc.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(url).pathname).length===1,'declared native handoff program missing')
 const frames=node=>node.activeFrame?[node]:node.inert?[]:node.children.filter(child=>typeof child!=='string').flatMap(frames)
 const frame=one(frames(one(doc.nodes(n=>n.tag==='root'),'wrapper document')).filter(n=>n.attrs.id==='mnhembedded'),'native careers frame')
 need(!frame.attrs.src,'unexpected native frame destination')
 const scripts=doc.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw?.includes('mnh_ci_onreadystatechange'))
 need(one(scripts,'native careers initialization').raw.trim()==='document.onreadystatechange = function(e){if(document.readyState === "complete"){mnh_ci_onreadystatechange(\'careers\', \'pushkar\');}};','native careers initialization changed')
}

const reviewedCity=raw=>typeof raw==='string'&&/^(?:Bengaluru|Bangalore)(?:, Karnataka)?(?:, India)?(?: \(Hybrid\))?$/.test(raw.trim())
// Only Markdown list markers at the start of a published line are formatting.
// Preserve all authored punctuation and words, including the trailing #OneSpace*.
const criteriaComparable=(value,markdown=false)=>(extractActiveDescription(markdown?value.replace(/^\s*\* /gm,''):value)??'').replace(/\s+/g,'')
function readNativeCriteria(html,currentLists){
 if(typeof html!=='string'||!extractActiveDescription(html))return null
 const doc=readNativeDocument(html)
 const media=[]
 const visit=node=>{if(['img','svg','canvas','picture','source','video','audio','object','embed','iframe'].includes(node.tag))media.push(node);for(const child of node.children??[])if(typeof child!=='string')visit(child)}
 visit(doc.nodes(node=>node.tag==='root')[0])
 // The only reviewed image is the original branding/social banner, not role
 // criteria. Unknown media may contain additional requirements absent in text.
 for(const node of media){
  if(node.tag!=='img'||Object.keys(node.attrs).some(key=>!['src','height','width'].includes(key)))return null
  const match=node.attrs.src?.match(/^data:image\/png;base64,([a-zA-Z\d+/]+={0,2})$/)
  if(!match||node.attrs.height!=='241'||node.attrs.width!=='642')return null
  const image=Buffer.from(match[1],'base64')
  if(image.length!==535224||sha(image)!==BRAND_IMAGE_SHA)return null
 }
 // Mirror only the text-affecting operation of the reviewed Quill encoder.
 // Its OL/UL regrouping retains authored child order and content. It removes
 // the whole direct UI subtree only when the input contains `data-list`.
 if(currentLists&&html.includes('data-list'))for(const li of doc.nodes(node=>node.tag==='li'))li.children=li.children.filter(child=>typeof child==='string'||!doc.hasClass(child,'ql-ui'))
 const description=doc.text(doc.nodes(node=>node.tag==='root')[0])
 const blocks=doc.nodes(node=>/^(?:p|h[1-6])$/.test(node.tag)).map(node=>doc.text(node))
 const responsibility=blocks.filter(value=>/^(?:What you will do|Key Responsibilities):?$/.test(value))
 const requirements=blocks.filter(value=>/^(?:Who you are|Technical Requirements|Basic Requirements):?$/.test(value))
 if(responsibility.length!==1||requirements.length!==1)return null
 const pair=[responsibility[0].replace(/:$/,''),requirements[0].replace(/:$/,'')].join('|')
 if(!['What you will do|Who you are','What you will do|Technical Requirements','Key Responsibilities|Basic Requirements'].includes(pair))return null
 const first=description.indexOf(responsibility[0]),second=description.indexOf(requirements[0],first+responsibility[0].length)
 if(first<0||second<0||description.slice(first+responsibility[0].length,second).trim().length<120)return null
 const after=second+requirements[0].length
 const ends=['What You Get:','What Success Looks Like in 6 Months:','Why Join Angel One?','At Angel One, our thriving culture'].map(marker=>description.indexOf(marker,after)).filter(index=>index>=0)
 if(description.slice(after,ends.length?Math.min(...ends):description.length).trim().length<120)return null
 return{description,locations:blocks.filter(value=>/^Location\s*:/.test(value)).map(value=>value.replace(/^Location\s*:\s*/,''))}
}
function qualify(list,detail,currentLists){
 const criteria=readNativeCriteria(detail.jdDisplay,currentLists),description=criteria?.description??''
 if(typeof list.jdDisplay!=='string'||description.length<500)return{reason:'missing-complete-native-role-criteria'}
 if(criteriaComparable(list.jdDisplay,true)!==description.replace(/\s+/g,''))return{reason:'listing-and-own-native-criteria-disagree'}
 const locations=[list.location,list.locationAddress,...(list.locationList??[]).flatMap(r=>[r.office,r.address]),...(detail.locationList??[]).flatMap(r=>[r.office,r.address])]
 const countries=[list.countryCode,detail.countryCode,...(list.locationList??[]).flatMap(r=>[r.country,r.countryCode]),...(detail.locationList??[]).flatMap(r=>[r.country,r.countryCode])].filter(value=>value!=null&&value!=='')
 if(locations.length<6||!locations.every(reviewedCity)||!countries.every(value=>['IN','India'].includes(value)))return{reason:'native-workplace-or-country-unqualified'}
 const described=criteria.locations
 if(described.length!==1||!reviewedCity(described[0]))return{reason:'native-description-workplace-unqualified'}
 const nativeCountry=countries.length?'India':locations.some(value=>/, India\b/.test(value))?'India':null
 const structured=[['Education',detail.educationList],['Required skills',detail.mandatorySkillList],['Additional skills',detail.nonMandatorySkillList]]
 for(const [,values]of structured)need(Array.isArray(values)&&values.every(value=>typeof value==='string'),'native structured criteria changed')
 return{description:description+structured.filter(([,values])=>values.length).map(([label,values])=>'\n'+label+': '+values.join('; ')).join(''),nativeCountry,locations,describedLocation:described[0]}
}

export async function collectCurrentAngelCollection(firstResponse,options={}){
 need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'observed public fetchImpl required')
 const allowed=new Set([CAREERS,GLOBAL,INTEGRATION,BOARD,CLIENT,ENCODER,TENANT]),ids=new Set(),responses=[firstResponse]
 const allowedURL=(url,method,body)=>{
  if(method==='GET')return body==null&&allowed.has(url)
  if(method!=='POST'||typeof body!=='string')return false
  let input;try{input=JSON.parse(body)}catch{return false}
  return url===LIST?same(input,LIST_INPUT):url===DETAIL&&ids.has(String(input.reqId))&&same(input,detailInput(input.reqId))
 }
 const transport=createBoundedPublicCareerTransport({source:'angelone',...options,allowedURL})
 const text=async(url,kind='html')=>{const body=await(kind==='js'?transport.fetchScript(url):transport.fetchText(url));responses.push({url,status:200,body,sha256:sha(body)});return body}
 const json=async(url,input)=>{const value=await transport.fetchJson(url,input?{method:'POST',body:JSON.stringify(input),headers:{Accept:'application/json','Content-Type':'application/json'}}:undefined);responses.push({url,status:200,requestMethod:input?'POST':'GET',requestBody:input,parsedBody:value,parsedBodySHA256:sha(JSON.stringify(value))});return value}
 const panel=async response=>{const value=readCurrentAngelCollectionPanel(response?response.body:await text(CAREERS));allowed.add(value.assetUrl);verifyRenderer(await text(value.assetUrl,'js'));for(const row of value.roles){ids.add(String(row.reqId));allowed.add(ownURL(row.reqId))}return value}
 const authority=async p=>{
  let firstWrapper=null
  if(p.roles.length){firstWrapper=ownURL(p.roles[0].reqId);verifyWrapper(await text(firstWrapper))}
  // These exact reviewed public programs derive the Angel One tenant from the
  // employer host, the unfiltered list POST, and the read-only detail POST.
  for(const url of[GLOBAL,INTEGRATION])need(sha(await text(url,'js'))===SHA.get(url),'native tenant/handoff program changed')
  const board=readNativeDocument(await text(BOARD))
  need(board.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(CLIENT).pathname).length===1&&board.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(GLOBAL).pathname).length===1,'native board client missing')
  const clientSHA=sha(await text(CLIENT,'js')),programs={...Object.fromEntries(SHA),[CLIENT]:clientSHA}
  need([SHA.get(CLIENT),CURRENT_CLIENT_SHA].includes(clientSHA),'native read-only API and pagination program changed')
  if(clientSHA===CURRENT_CLIENT_SHA){
   need(board.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(ENCODER).pathname).length===1,'declared native description encoder missing')
   need(sha(await text(ENCODER,'js'))===ENCODER_SHA,'native description encoder program changed')
   programs[ENCODER]=ENCODER_SHA
  }
  const tenant=await json(TENANT)
  need(tenant.clientId===1097&&tenant.clientName==='AngelOne'&&tenant.companyWebsite===CAREERS,'native employer tenant conflict')
  return{firstWrapper,employer:{clientId:tenant.clientId,clientName:tenant.clientName,companyWebsite:tenant.companyWebsite},programs}
 }
 const listing=async p=>{const result=await json(LIST,LIST_INPUT);need(result&&Array.isArray(result.reqDetailsBOList)&&result.requesterTitle===''&&result.hrXmlModel===null&&same(result.reqDetailsBOList,p.roles),'unfiltered corporate and native inventory disagree');return result.reqDetailsBOList}
 const details=async(rows,firstWrapper)=>{
  const results=[]
  for(const row of rows){const url=ownURL(row.reqId);if(url!==firstWrapper)verifyWrapper(await text(url));const response=await json(DETAIL,detailInput(row.reqId)),detail=response?.data?.reqDetailsBO
   need(response.status===200&&detail&&detail.reqId===row.reqId&&detail.reqTitle===row.reqTitle&&detail.statusId===3&&detail.requisitionPublished===true,'own native role identity/publication changed')
   need(detail.expMin===row.expMin&&detail.expMax===row.expMax&&same(detail.locationList,row.locationList),'own role location or experience disagrees with listing')
   results.push({listing:row,detail,sourceUrl:url})
  }
  return results
 }
 try{
  const openingPanel=await panel(firstResponse),openingAuthority=await authority(openingPanel),openingRows=await listing(openingPanel),opening=await details(openingRows,openingAuthority.firstWrapper)
  const closingPanel=await panel(),closingAuthority=await authority(closingPanel),closingRows=await listing(closingPanel),closing=await details(closingRows,closingAuthority.firstWrapper)
  need(same(openingAuthority,closingAuthority)&&same(openingPanel,closingPanel)&&same(opening,closing),'closing full native inventory, criteria or authority changed')
  const finalPanel=await panel(),finalRows=await listing(finalPanel)
  need(same(openingPanel,finalPanel)&&same(openingRows,finalRows),'final inventory census changed after closing details')
  const failures=[],qualified=[]
  for(const row of opening){const result=qualify(row.listing,row.detail,openingAuthority.programs[CLIENT]===CURRENT_CLIENT_SHA);if(result.reason)failures.push({jobId:String(row.listing.reqId),reason:result.reason,nativeRecord:row});else qualified.push({...row,qualified:result})}
  const cap=options.maxJobs??Math.max(qualified.length,1);need(Number.isSafeInteger(cap)&&cap>0,'positive result cap required')
  for(const row of qualified.slice(cap))failures.push({jobId:String(row.listing.reqId),reason:'caller-result-cap',nativeRecord:row})
  const complete=failures.length===0,checkedAt=options.now?options.now():new Date().toISOString()
  const jobs=qualified.slice(0,cap).map(({listing:row,detail,sourceUrl,qualified:q})=>({jobId:String(row.reqId),requisitionId:String(row.reqId),title:row.reqTitle,company:'Angel One',source:'angelone',sourceUrl,applyUrl:sourceUrl,link:sourceUrl,location:row.location,city:'Bangalore',country:'India',employmentType:row.employmentType,department:row.buName,experienceMin:row.expMin,experienceMax:row.expMax,
   jobDescription:q.description,sourceDescription:detail.jdDisplay,nativeListing:row,nativeDetail:detail,sourceApprovalDate:row.approvedOn??null,postingDate:null,closingDate:null,scrapedAt:checkedAt,
   sourceNativeCountry:q.nativeCountry,sourceCountryInferredFromCity:!q.nativeCountry,sourceCountryEvidence:{kind:q.nativeCountry?'native-role-location-country':'reviewed-native-workplace-geography',publisherCountryExplicit:Boolean(q.nativeCountry),rawLocations:q.locations,describedLocation:q.describedLocation,...(!q.nativeCountry?{geography:GEOGRAPHY}:{})},
   sourceDetailComplete:true,sourceFullDescriptionPresent:true,sourceDescriptionInspected:true,nativeRoleClosingReconciled:true,sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,applicationValidationQualified:false,applicationSubmissionPerformed:false}))
  const reason=complete?'All configured current corporate and unfiltered native vacancies have matching complete published details and workplace evidence; final census matches.':`${failures.length} native role remains held for criteria, workplace evidence or a caller result cap.`
  const inventoryEvidence={status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:responses.length,reportedTotal:openingRows.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:checkedAt,reason}
  const audit={source:'angelone',observedListingCount:openingRows.length,candidateDetails:opening.length,extractedDetailJobs:jobs.length,failures,exclusions:[],nativeOpeningInventory:opening,nativeClosingInventory:closing,nativeFinalCensus:finalRows,nativeEmployerAuthority:openingAuthority.employer,rendererProgramSHA256:RENDERER,nativeProgramSHA256:openingAuthority.programs,corporateTitleFilter:openingPanel.corporateTitleFilter,corporateRenderedTotal:openingPanel.renderedTotal,closingFullNativeInventoryMatch:true,closingInventoryMatches:true,closingStable:true,finalCensusAfterClosingDetails:true,listingPaginationComplete:true,publicInventoryComplete:complete,sourceScopeComplete:complete,sourceListingComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null,browserEquivalenceComplete:false,applicationValidationQualified:false,lifecycleCleanupAllowed:complete,remainingCondition:reason}
  if(!complete)attachSourceObservationEvidence(jobs,{...audit,recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:audit})
  if(jobs[0])jobs[0].nativeCollectionEvidence=audit
  attachInventoryEvidence(jobs,inventoryEvidence)
  const result={...audit,jobs,heldRoles:failures,nativeRoles:openingRows,inventoryEvidence,responses}
  if(options.onAudit)await options.onAudit(result)
  return result
 }finally{transport.close()}
}
