import { isDeepStrictEqual as equal } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const HOME='https://noventiqai.com/'
const CAREER=HOME+'career/'
const DEPLOYMENT='https://vapt-production-fbewe3c2f5axg3fu.centralindia-01.azurewebsites.net'
const POLICY=DEPLOYMENT+'/data-protection-and-privacy-policy/'
const BOARD=DEPLOYMENT+'/job-listings/'
const SITEMAP=DEPLOYMENT+'/careers-sitemap.xml'
const EMPLOYER='Noventiq Global AI Solutions Private Limited'
const PREDECESSOR='G7 CR Technologies India Private Limited'
const REVIEWED_CITY_WORKPLACES=new Map([['Bangalore, Karnataka','Bangalore'],['Mumbai','Mumbai'],['Bangalore, Karnataka, India','Bangalore'],['Mumbai, India','Mumbai']])
// This is geographic evidence for an exact visible workplace, not an employer
// country field or evidence that the employer has a Mumbai office.
const REVIEWED_WORKPLACE_GEOGRAPHY=new Map([['Mumbai',Object.freeze({city:'Mumbai',country:'India',
 sourceUrl:'https://mumbaicity.gov.in/en/tourism/how-to-reach/',
 authority:'District Administration, Mumbai City Collectorate',reviewedAt:'2026-12-06'})]])
const requireCurrent=(ok,message,evidence={})=>{if(!ok)throw Object.assign(new Error('G7 CR current deployment: '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false},evidence)}
const one=(nodes,label)=>{requireCurrent(nodes.length===1,'unique '+label);return nodes[0]}
const classes=node=>(node.attrs.class??'').split(/\s+/)
const children=(node,predicate,{hidden=false}={})=>!hidden&&node.inert?[]:[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child!=='string').flatMap(child=>children(child,predicate,{hidden}))]
const links=doc=>doc.nodes(node=>node.tag==='a').map(node=>node.attrs.href)
function page(html,url,title){
 const doc=readNativeDocument(html,{sourceRanges:true})
 requireCurrent(equal(activeHead(html).titles,[title]),'active employer/page title changed: '+url)
 requireCurrent(one(doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'),'page canonical').attrs.href===url,'foreign canonical: '+url)
 return doc
}
export const isCurrentG7CrDeployment=html=>equal(activeHead(html).titles,['Home | Noventiq Global AI Solutions'])

async function authority(home,fetchText){
 const homeDoc=page(home,HOME,'Home | Noventiq Global AI Solutions'),homeLinks=links(homeDoc)
 requireCurrent(homeLinks.includes('https://www.linkedin.com/company/noventiq-global-ai-solutions/')&&homeLinks.includes(CAREER)&&homeLinks.includes(POLICY),'current employer identity and published handoffs')
 const career=await fetchText(CAREER),careerDoc=page(career,CAREER,'Career | Noventiq Global AI Solutions')
 requireCurrent(links(careerDoc).includes(BOARD)&&links(careerDoc).includes(POLICY),'current published careers handoff')
 const privacy=await fetchText(POLICY),privacyDoc=page(privacy,POLICY,'Data Protection and Privacy Policy | Noventiq Global AI Solutions')
 const text=privacyDoc.text(one(privacyDoc.nodes(node=>node.tag==='body'),'privacy body'))
 requireCurrent(text.includes(EMPLOYER+' (Formerly known as '+PREDECESSOR+')')&&links(privacyDoc).includes('https://noventiqai.com'),'current legal employer and predecessor')
 const address=privacyDoc.text(one(privacyDoc.nodes(node=>node.tag==='p'&&/^Registered Address:/.test(privacyDoc.text(node))),'registered office address'))
 requireCurrent(address==='Registered Address: No 10/4, 2nd, 3rd, 5th and 6th Floor Mithra Towers, Kasturba Road, Bangalore, Karnataka, India, PIN- 560001','registered office country and workplace changed')
 return{employer:EMPLOYER,predecessor:PREDECESSOR,home:HOME,career:CAREER,policy:POLICY,board:BOARD,
  office:{sourceUrl:POLICY,rawAddress:address,city:'Bangalore',state:'Karnataka',country:'India',postalCode:'560001',employer:EMPLOYER}}
}

async function listings(fetchText){
 const html=await fetchText(BOARD),doc=page(html,BOARD,'Job Listings | Noventiq Global AI Solutions')
 const rows=doc.nodes(node=>node.tag==='div'&&classes(node).includes('card_box2')&&children(node,child=>child.tag==='a'&&child.attrs.href?.includes('/job-details/')).length>0).map(card=>{
  const anchor=one(children(card,node=>node.tag==='a'&&node.attrs.href?.includes('/job-details/')),'current role card link')
  return{title:doc.text(one(children(anchor,node=>node.tag==='h4'),'current role card title')),sourceUrl:anchor.attrs.href}
 })
 requireCurrent(rows.length>0&&rows.length<=25&&new Set(rows.map(row=>row.sourceUrl)).size===rows.length,'bounded unique current listings')
 for(const row of rows)requireCurrent(row.title&&row.sourceUrl.startsWith(DEPLOYMENT+'/job-details/')&&/^\/job-details\/[a-z0-9-]+\/$/.test(new URL(row.sourceUrl).pathname)&&new URL(row.sourceUrl).origin===DEPLOYMENT&&!new URL(row.sourceUrl).search&&!new URL(row.sourceUrl).hash,'current own job URL')
 const published=new Set(links(doc).filter(url=>url?.includes('/job-details/')))
 requireCurrent(published.size===rows.length&&rows.every(row=>published.has(row.sourceUrl)),'whole current board job links')
 const allowed=new Set([HOME,CAREER,DEPLOYMENT+'/career/',POLICY,BOARD,...rows.map(row=>row.sourceUrl)])
 for(const node of doc.nodes(node=>['a','button'].includes(node.tag))){
  const href=node.attrs.href||'',label=doc.text(node)+' '+(node.attrs['aria-label']||'')
  if(!/careers?|jobs?|vacanc|recruit|opening|load more/i.test(href+' '+label)&&!/^\s*(?:next|previous)\s*$/i.test(label)&&!/\b(?:next|prev)\b/.test(node.attrs.rel||''))continue
  requireCurrent(!Object.keys(node.attrs).some(key=>/^on/i.test(key))&&!/\b(?:next|prev)\b/.test(node.attrs.rel||''),'unreviewed listing navigation or pagination')
  requireCurrent(href&&allowed.has(new URL(href,BOARD).href),'unreviewed listing navigation '+href)
 }
 const sitemap=await fetchText(SITEMAP),urls=[...sitemap.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map(match=>match[1].replace(/<!\[CDATA\[|\]\]>/g,'').trim())
 requireCurrent(urls.length===rows.length&&new Set(urls).size===rows.length&&rows.every(row=>urls.includes(row.sourceUrl)),'current careers sitemap and listings disagree')
 return rows
}

function application(doc,html,url){
 const cta=one(doc.nodes(node=>node.tag==='section'&&classes(node).includes('cta_about_section')&&/Interested\? Apply now!/.test(doc.text(node))),'native apply section')
 const button=one(children(cta,node=>node.tag==='a'&&node.attrs['data-bs-toggle']==='modal'),'native modal apply button')
 requireCurrent(button.attrs.href==='javascript:void(0)'&&/^#common_cta_modal_block_[a-f0-9]{32}$/.test(button.attrs['data-bs-target']??''),'native apply modal target')
 const root=one(doc.nodes(node=>node.tag==='root'),'document root')
 // Only the exact modal named by the active native apply button is read as
 // application data. Its initial aria-hidden state is expected; other hidden
 // content cannot supply vacancy criteria, employer identity or location.
 const modal=one(children(root,node=>node.attrs.id===button.attrs['data-bs-target'].slice(1),{hidden:true}),'declared native apply modal')
 requireCurrent(classes(modal).includes('modal')&&modal.attrs['aria-hidden']==='true'&&!Object.hasOwn(modal.attrs,'hidden')&&!Object.hasOwn(modal.attrs,'inert'),'native modal state')
 const form=one(children(modal,node=>node.tag==='form',{hidden:true}),'native application form')
 const action=new URL(form.attrs.action,url)
 requireCurrent(form.attrs.method==='post'&&classes(form).includes('wpcf7-form')&&action.origin===DEPLOYMENT&&action.pathname===new URL(url).pathname&&!action.search&&/^#wpcf7-f\d+-p\d+-o1$/.test(action.hash),'native same-role application destination')
 const controls=children(form,node=>['input','select','textarea'].includes(node.tag),{hidden:true})
 const named=controls.filter(node=>node.attrs.name),fields=named.map(node=>({tag:node.tag,...node.attrs,name:node.attrs.name,required:node.attrs['aria-required']==='true'||Object.hasOwn(node.attrs,'required'),options:node.tag==='select'?children(node,child=>child.tag==='option',{hidden:true}).map(option=>option.attrs.value):undefined}))
 requireCurrent(new Set(fields.map(field=>field.name)).size===fields.length,'unique native application field names')
 const field=name=>one(fields.filter(value=>value.name===name),'native application '+name)
 requireCurrent(field('_wpcf7_unit_tag').value===action.hash.slice(1)&&field('_wpcf7').value==='2853','native form binding')
 for(const [name,type]of[['your-name','text'],['your-email','email'],['your-mobile','tel']])requireCurrent(field(name).type===type&&field(name).required,'native required '+name)
 requireCurrent(field('your-message').tag==='textarea'&&field('your-message').required&&field('privacy-policy').type==='checkbox'&&equal(field('hear-about-us').options,['','Fresher','Experienced']),'native application questions and consent')
 requireCurrent(children(form,node=>node.tag==='input'&&node.attrs.type==='submit',{hidden:true}).length===1,'native submit control')
 const honeypot=field('honeypot-149'),seed=field('_wpcf7_ak_js')
 requireCurrent(/^wpcf7-[a-f0-9]{13}-field$/.test(honeypot.id??'')&&honeypot.type==='text'&&honeypot.value===''&&honeypot.autocomplete==='new-password','bounded native honeypot declaration')
 const wrapper=one(children(form,node=>node.attrs.id===honeypot.id.replace(/-field$/,'-wrapper'),{hidden:true}),'bound honeypot wrapper')
 requireCurrent(classes(wrapper).includes('cf7apps-honeypot-wrap')&&children(wrapper,node=>node.tag==='label'&&node.attrs.for===honeypot.id,{hidden:true}).length===1,'bound native honeypot label')
 requireCurrent(seed.type==='hidden'&&seed.id==='ak_js_1'&&/^\d{1,3}$/.test(seed.value??''),'bounded hidden native anti-spam seed')
 const program=one(children(form,node=>node.tag==='script',{hidden:true}),'native anti-spam program')
 requireCurrent(equal(Object.keys(program.attrs),['nonce'])&&/^[A-Za-z0-9+/]{43}=$/.test(program.attrs.nonce??'')&&program.raw.trim()==='document.getElementById( "ak_js_1" ).setAttribute( "value", ( new Date() ).getTime() );','exact native anti-spam program')
 const nonces=doc.nodes(node=>node.tag==='script'&&node.attrs.nonce).map(node=>node.attrs.nonce)
 requireCurrent(nonces.length>0&&nonces.every(nonce=>nonce===program.attrs.nonce),'native document CSP nonce binding')
 return{action:action.href,modalId:modal.attrs.id,attributes:form.attrs,fields,sourceHTML:html.slice(form.sourceStart,form.sourceEnd),requestValues:{honeypotId:honeypot.id.replace(/-field$/,''),antiSpamSeed:seed.value,cspNonce:program.attrs.nonce}}
}

function comparableApplication(model){
 // These values belong to the captured public form's request bookkeeping.
 // Keep originals in observations; normalize only their validated bindings for
 // the closing comparison. No form, challenge or anti-spam control is executed.
 const {requestValues,...retained}=model,{honeypotId,antiSpamSeed,cspNonce}=requestValues
 const fields=model.fields.map(field=>field.name==='honeypot-149'?{...field,id:'<REQUEST-ID>-field'}:field.name==='_wpcf7_ak_js'?{...field,value:'<REQUEST-SEED>'}:field)
 const seedTag='<input type="hidden" id="ak_js_1" name="_wpcf7_ak_js" value="'+antiSpamSeed+'"/>'
 requireCurrent(model.sourceHTML.split(honeypotId).length===4&&model.sourceHTML.split(seedTag).length===2&&model.sourceHTML.split('nonce="'+cspNonce+'"').length===2,'exact request-specific form carriers')
 const sourceHTML=model.sourceHTML.replaceAll(honeypotId,'<REQUEST-ID>').replace(seedTag,seedTag.replace('value="'+antiSpamSeed+'"','value="<REQUEST-SEED>"')).replace('nonce="'+cspNonce+'"','nonce="<DOCUMENT-CSP-NONCE>"')
 return{...retained,fields,sourceHTML}
}

async function detail(row,fetchText,employerAuthority){
 const html=await fetchText(row.sourceUrl),doc=page(html,row.sourceUrl,row.title+' | Noventiq Global AI Solutions')
 const title=one(doc.nodes(node=>node.tag==='h2'&&doc.text(node)===row.title),'active role title')
 const header=one(doc.nodes(node=>node.tag==='section'&&children(node,child=>child===title).length===1),'role employer section')
 requireCurrent(doc.text(header).includes('Noventiq Global AI Solutions Pvt. Ltd'),'role employer identity')
 const criteria=one(doc.nodes(node=>node.tag==='section'&&classes(node).includes('blog_section')),'whole role criteria')
 const description=doc.text(header)+' '+doc.text(criteria)
 requireCurrent(description.length>1000&&/Job Summary/.test(description)&&/Key Responsibilities/.test(description),'complete native role criteria')
 const locations=children(criteria,node=>node.tag==='li').map(node=>doc.text(node)).filter(text=>/^Location:/.test(text))
 const location=one(locations,'native workplace').replace(/^Location:\s*/,'')
 const city=normalizeCity(location.split(',')[0].trim())
 requireCurrent(REVIEWED_CITY_WORKPLACES.get(location)===city,'unreviewed native role workplace or conflicting country qualifier')
 const sourceNativeCountry=location.endsWith(', India')?'India':null
 const office=location==='Bangalore, Karnataka'?employerAuthority.office:null
 const geography=!sourceNativeCountry&&!office?REVIEWED_WORKPLACE_GEOGRAPHY.get(location):null
 const country=sourceNativeCountry||office?.country||geography?.country||null
 const titleLabels=children(criteria,node=>node.tag==='li').map(node=>doc.text(node)).filter(text=>/^Job Title\s*[–—:-]/.test(text))
 requireCurrent(one(titleLabels,'native role label').replace(/^Job Title\s*[–—:-]\s*/,'')===row.title,'native role title binding')
 return{...row,jobDescription:description,sourceDescription:html.slice(header.sourceStart,header.sourceEnd)+'\n'+html.slice(criteria.sourceStart,criteria.sourceEnd),location,city,country,
  sourceNativeCountry,sourceCountryInferredFromCity:Boolean(geography),sourceCountryInferredFromOffice:Boolean(office),
  sourceCountryEvidence:{kind:sourceNativeCountry?'native-role-location-country':office?'native-workplace-matched-employer-office':geography?'reviewed-native-workplace-geography':'native-country-unresolved',publisherCountryExplicit:Boolean(sourceNativeCountry),rawLocation:location,normalizedCity:city,...(office?{office}:{}),...(geography?{geography}:{})},
  nativeApplicationModel:application(doc,html,row.sourceUrl)}
}

export async function fetchCurrentG7CrDeployment(home,fetchText,{now=()=>new Date().toISOString(),maxJobs}={}){
 let reads=1
 const read=async(url)=>{reads++;return fetchText(url)}
 const openingAuthority=await authority(home,read)
 const acquire=async(auth)=>{const rows=await listings(read),details=[];for(const row of rows)details.push(await detail(row,read,auth));return details}
 const opening=await acquire(openingAuthority),closingAuthority=await authority(await read(HOME),read),closing=await acquire(closingAuthority)
 const comparable=rows=>rows.map(row=>({...row,nativeApplicationModel:comparableApplication(row.nativeApplicationModel)}))
 requireCurrent(equal(openingAuthority,closingAuthority)&&equal(comparable(opening),comparable(closing)),'closing full native authority, vacancies, criteria or application questions changed')
 const finalCensus=await listings(read)
 requireCurrent(equal(opening.map(({title,sourceUrl})=>({title,sourceUrl})),finalCensus),'final native inventory census changed after closing details')
 const id=row=>new URL(row.sourceUrl).pathname.split('/').filter(Boolean).at(-1)
 const failures=opening.filter(row=>!row.country).map(row=>({id:id(row),reason:'native-country-workplace-unqualified',nativeRecord:row}))
 const qualified=opening.filter(row=>row.country==='India'),cap=maxJobs??Math.max(qualified.length,1)
 requireCurrent(Number.isSafeInteger(cap)&&cap>0,'positive result cap')
 const selected=qualified.slice(0,cap)
 failures.push(...qualified.slice(cap).map(row=>({id:id(row),reason:'caller-result-cap',nativeRecord:row})))
 const complete=failures.length===0,checkedAt=now()
 const jobs=selected.map(row=>({ ...row,jobId:id(row),requisitionId:id(row),source:'g7cr',company:'G7 CR Technologies',nativeEmployer:EMPLOYER,
  locationProvenance:row.sourceCountryEvidence.kind,applyUrl:row.sourceUrl,link:row.sourceUrl,scrapedAt:checkedAt,postingDate:null,closingDate:null,
  sourceDetailComplete:true,sourceFullDescriptionPresent:true,sourceDescriptionInspected:true,nativeRoleClosingReconciled:true,sourceListingComplete:complete,sourceScopeComplete:complete,
  applicationValidationQualified:false,applicationSubmissionPerformed:false,lifecycleCleanupAllowed:complete}))
 const reason=complete?'Every configured native vacancy has full criteria and country evidence; the final listing and sitemap census matches.':`${failures.length} native vacancy remains held for unresolved country evidence or a caller result cap.`
 const audit={source:'g7cr',...(!complete?{recordKind:'vacancy-rows',observedRecordCount:opening.length,observedVacancyCount:opening.length}:{}),observedListingCount:opening.length,candidateDetails:opening.length,extractedDetailJobs:jobs.length,excludedDetailJobs:0,jobs:jobs.map(job=>({id:job.jobId})),failures,exclusions:[],nativeEmployerAuthority:openingAuthority,nativeOpeningInventory:opening,nativeClosingInventory:closing,nativeFinalCensus:finalCensus,closingFullNativeInventoryMatch:true,closingInventoryMatches:true,finalCensusAfterClosingDetails:true,listingPaginationComplete:true,closingComparisonNormalization:['bound-honeypot-id','hidden-akismet-seed','document-bound-csp-nonce'],publicInventoryComplete:complete,sourceScopeComplete:complete,sourceListingComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null,browserEquivalenceComplete:false,applicationValidationQualified:false,lifecycleCleanupAllowed:complete,remainingCondition:reason}
 requireCurrent(jobs.length>0||complete,'no qualified native India vacancies; unresolved countries are not a verified empty inventory',{nativeCollectionEvidence:audit})
 if(!complete)attachSourceObservationEvidence(jobs,audit)
 Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:audit})
 if(jobs[0])jobs[0].nativeCollectionEvidence=audit
 return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,surface:BOARD,pagesFetched:reads,reportedTotal:opening.length,indiaFacetCount:complete?jobs.length:null,verifiedAt:checkedAt,reason})
}
