import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument,extractActiveDescription} from '../../scraper-support/utils/activeNativeHtml.js'
import {clientScriptDeclarations,hasClientDocumentBase} from '../../scraper-support/utils/reviewedClientProgram.js'
import {readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {nativeCountryName,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readCurrentQuadeyeRound,readQuadeyeRegisteredModule} from './currentObservation20261129.js'

const profile=JSON.parse(readFileSync(new URL('./currentCollectionProfile20261206.json',import.meta.url),'utf8'))
const key=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase()
const fix=value=>value.replace(/\bcypto\b/gi,'Crypto')
const fail=(ok,message)=>{if(!ok)throw Object.assign(Error('Quadeye configured public inventory: '+message),{
 failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
})}
const one=(values,label)=>{fail(values.length===1,'unique '+label);return values[0]}
const textKey=value=>extractActiveDescription(value)?.replace(/\s+/g,' ').trim()
const detailURL=row=>profile.origin+'/jobs/'+row.id+'/'+row.Posting_Title.toLowerCase().trim().replace(/[^a-z0-9\s-]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-')+'?source=CareerSite'
const applyURL=row=>profile.origin+'/job-apply?id='+encodeURIComponent(row.id)+'&title='+encodeURIComponent(row.Posting_Title)
// The current office country tabs use these labels rather than Intl's names.
const country=value=>nativeCountryName(({usa:'US','hong kong':'HK'})[key(value)]??value)
const walk=function*(value){if(!value||typeof value!=='object')return;yield value;for(const child of Object.values(value))yield*walk(child)}
const literal=node=>{
 if(node?.type==='Literal'&&!node.regex)return node.value
 if(node?.type==='UnaryExpression'&&node.operator==='-'&&typeof node.argument?.value==='number')return -node.argument.value
 if(node?.type==='ArrayExpression')return node.elements.map(literal)
 if(node?.type==='ObjectExpression')return Object.fromEntries(node.properties.map(property=>{
  fail(property.type==='Property'&&!property.computed&&property.kind==='init'&&!property.method,'literal office property')
  return [property.key.name??property.key.value,literal(property.value)]
 }))
 fail(false,'literal office data')
}

export const currentQuadeyeCollectionURLs=[profile.careerURL,profile.contactURL,profile.contactProgram.url,profile.detailProgram.url]

function page(html,url,route){
 fail(!hasClientDocumentBase(html),'unexpected document base')
 const doc=readNativeDocument(html),schemas=[]
 const visit=value=>{if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object'){schemas.push(value);if(value['@graph'])visit(value['@graph'])}}
 for(const node of doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'))visit(JSON.parse(node.raw))
 const publisher=one(schemas.filter(value=>value['@type']==='Organization'&&value['@id']===profile.origin+'/#organization'),'publisher')
 fail(publisher.name==='Quadeye'&&publisher.url===profile.origin,'publisher identity')
 const canonical=one(doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'),'canonical URL').attrs.href
 fail(canonical===url.split('?')[0],'canonical identity')
 if(route){
  const records=readLiteralFlightRecords(html);fail(records instanceof Map,'literal route records')
  const [moduleKey]=one([...records].filter(([,value])=>value.raw.startsWith('I')&&JSON.parse(value.raw.slice(1))[0]===route.module),'declared route module')
  const reference=[]
  for(const record of records.values())for(const value of walk(record.value))if(Array.isArray(value)&&value[0]==='$'&&value[1]==='$L'+moduleKey)reference.push(value[3])
  const props=one(reference,'activated route component')
  if(route.id!==undefined)fail(props.id===route.id,'own role route ID')
  fail(clientScriptDeclarations(html).some(node=>node.attrs.src===new URL(route.url).pathname),'declared route program')
 }
 const links=doc.nodes(node=>node.tag==='a'&&node.attrs.href).map(node=>({url:new URL(node.attrs.href,profile.origin).href,text:doc.text(node)}))
 return {doc,publisher,schemas,links}
}

function recruitingLinks(value){
 const links=value.links.filter(link=>/jobs?|careers?|vacan|open positions|current openings/i.test(link.text+' '+link.url))
 fail(links.some(link=>link.url===profile.listingURL),'current declared jobs navigation')
 for(const link of links)fail([profile.listingURL,profile.careerURL].includes(link.url)||/^mailto:career@quadeye\.com$/i.test(link.url),'additional recruiting handoff '+link.url)
 return [...new Set(links.map(link=>link.url))].sort()
}

async function pinned(io,spec){
 const packet=await io.read(spec.url,'js')
 fail(packet.bodyBytes===spec.bytes&&packet.bodySHA256===spec.sha256,'reviewed active program changed '+spec.url)
 return packet
}

async function context(io){
 const careers=await io.read(profile.careerURL),career=page(careers.text,profile.careerURL)
 const contact=await io.read(profile.contactURL),locationPage=page(contact.text,profile.contactURL,profile.contactProgram)
 const program=await pinned(io,profile.contactProgram)
 const source=readQuadeyeRegisteredModule(program.text,profile.contactProgram.module)
 const tree=parse('('+source+')',{ecmaVersion:'latest',sourceType:'script'})
 const declaration=one([...walk(tree)].filter(node=>node.type==='VariableDeclarator'&&node.id?.name==='ta'&&node.init?.type==='ArrayExpression'),'rendered office array')
 const rows=literal(declaration.init),seen=new Set()
 fail(rows.length>0&&rows.length<=100&&source.includes('ta.filter(n=>n.country===to[i])'),'office country-tab binding')
 const offices=rows.map(row=>{
  const normalized=country(row.country)
  fail(typeof row.city==='string'&&row.city.trim()&&normalized&&typeof row.address==='string'&&row.address.trim()&&!seen.has(key(row.city)),'unique country-bound employer office')
  seen.add(key(row.city));return {city:row.city,country:normalized,nativeCountry:row.country,address:row.address}
 })
 return {offices,careerLinks:recruitingLinks(career),contactLinks:recruitingLinks(locationPage),publisher:career.publisher,programSHA256:program.bodySHA256}
}

export function qualifyQuadeyeWorkplaces(row,offices){
 const supplied=row.Country==null||row.Country===''?null:country(row.Country)
 if(row.Country!=null&&row.Country!==''&&!supplied)return {known:false,india:false,reason:'unrecognized-native-country'}
 const raw=(Array.isArray(row.Job_Location)?row.Job_Location:row.Job_Location?[row.Job_Location]:row.City?[row.City]:[])
 if(!raw.every(value=>typeof value==='string'&&value.trim()))return {known:false,india:false,reason:'invalid-native-workplaces'}
 const locations=[...new Set(raw.map(value=>value.trim()))],officesByCity=new Map(offices.map(office=>[key(office.city),office]))
 const evidence=locations.map(label=>{
  const native=country(label),office=officesByCity.get(profile.officeAliases[key(label)]??key(label))
  return {label,country:native??office?.country??null,kind:native?'explicit-native-workplace-country':office?'employer-office-association':'unresolved-workplace',office:office??null}
 })
 const countries=[...new Set(evidence.map(value=>value.country).filter(Boolean))]
 // A remote option does not erase a separately published India workplace.
 // It also never supplies a country for a remote-only role.
 if(supplied&&countries.length&&!countries.includes(supplied)||supplied&&supplied!=='India'&&countries.includes('India'))return {known:false,india:false,reason:'native-country-workplace-conflict',locations,evidence}
 const india=supplied==='India'||countries.includes('India')
 const known=india||Boolean(supplied)||evidence.length>0&&evidence.every(value=>value.country&&value.country!=='India')
 return {known,india,locations,evidence,sourceNativeCountry:row.Country??null,
  kind:supplied?'explicit-native-country':evidence.some(value=>value.country==='India'&&value.kind==='explicit-native-workplace-country')?'explicit-native-workplace-country':'employer-office-association',
  reason:known?null:'native-workplace-country-unresolved'}
}

function qualify(row,native,visible,now){
 fail(native?.success===true&&native.data&&Object.keys(native).every(name=>['success','data','cached'].includes(name)),'own native detail envelope')
 const own=native.data
 const {Sub_Users:listingUsers,Job_Description:listingDescription,...listingFields}=row
 const {Sub_Users:detailUsers,Job_Description:detailDescription,...detailFields}=own
 // Sub_Users is recruiter administration metadata; it is not vacancy content.
 void listingUsers;void detailUsers
 fail(isDeepStrictEqual(listingFields,detailFields)&&textKey(listingDescription)&&textKey(listingDescription)===textKey(detailDescription),'listing and own public criteria/fields mismatch')
 const posting=one(visible.schemas.filter(value=>value['@type']==='JobPosting'),'own JobPosting')
 const canonical=detailURL(row).split('?')[0]
 fail(posting.identifier?.name==='Quadeye'&&posting.identifier.value===row.id&&posting.url===canonical&&posting['@id']===canonical+'#job','own publisher-local job identity')
 fail(posting.hiringOrganization?.name==='Quadeye'&&posting.hiringOrganization.sameAs===profile.origin,'own hiring employer')
 fail(posting.title===row.Posting_Title||posting.title===fix(row.Posting_Title),'own role title')
 fail(textKey(detailDescription)&&textKey(detailDescription)===textKey(posting.description),'complete own criteria/schema mismatch')
 // These native fields are optional. The current page synthesizes schema dates
 // at request time and defaults unknown schema workplace countries to IN.
 // Neither generated value is an authority for publication or geography.
 const opened=nativeDate(row.Date_Opened),target=nativeDate(row.Target_Date)
 if(opened.iso&&target.iso)fail(target.iso>=opened.iso,'native expiry precedes publication')
 if(target.iso&&target.iso<=now)return {expired:true,own,posting,opened,target}
 return {own,posting,opened,target}
}

export async function runCurrentQuadeyeCollection(io,first,options,allowURL){
 const now=(options.now??(()=>new Date().toISOString()))(),opening=await readCurrentQuadeyeRound(io,first)
 const before=await context(io),facts=[],exclusions=[],countryHolds=[],criteriaHolds=[]
 let detailProgram=null
 for(const record of opening.records){
  const row=record.nativeRecord
  if(row.Publish===false||/^(filled|closed|cancelled|canceled)$/i.test(row.Job_Opening_Status||'')||row.Date_Closed){exclusions.push({id:row.id,reason:'native-unpublished-or-closed'});continue}
  if(row.Publish!==true||row.Job_Opening_Status!=='In-progress'){criteriaHolds.push({id:row.id,reason:'native-availability-unqualified'});continue}
  const geography=qualifyQuadeyeWorkplaces(row,before.offices)
  const url=detailURL(row),api=profile.inventoryURL+'/'+row.id
  allowURL(url);allowURL(api)
  const html=await io.read(url),native=(await io.read(api,'json')).value
  if(!detailProgram)detailProgram=await pinned(io,profile.detailProgram)
  let fact
  try{const visible=page(html.text,url,{...profile.detailProgram,id:row.id});fact=qualify(row,native,visible,now)}
  catch(error){criteriaHolds.push({id:row.id,reason:error.message});continue}
  if(fact.expired){exclusions.push({id:row.id,reason:'native-expired'});continue}
  if(!geography.known){countryHolds.push({id:row.id,...geography});continue}
  if(!geography.india){exclusions.push({id:row.id,reason:'current-public-workplaces-outside-India',geography});continue}
  facts.push({row,...fact,geography,url})
 }
 if(detailProgram)await pinned(io,profile.detailProgram)
 const after=await context(io),closing=await readCurrentQuadeyeRound(io)
 fail(isDeepStrictEqual(before,after)&&isDeepStrictEqual(opening.publisher,closing.publisher)&&isDeepStrictEqual(opening.payload.data,closing.payload.data),'closing configured inventory or office authority changed')
 const selected=options.maxJobs==null?facts:facts.slice(0,options.maxJobs)
 const complete=!countryHolds.length&&!criteriaHolds.length&&selected.length===facts.length
 const jobs=selected.map(fact=>{
  const indiaPlaces=fact.geography.evidence.filter(value=>value.country==='India'),nativeAddress=fact.geography.kind==='explicit-native-workplace-country'
  const location=nativeAddress?fact.geography.locations.join(', '):indiaPlaces.map(value=>value.label+', India').join('; ')
  return {source:'quadeye',company:'QuadEye',jobId:fact.row.id,requisitionId:null,title:fix(fact.row.Posting_Title),nativeRawTitle:fact.row.Posting_Title,
   country:'India',city:fact.row.City??null,state:fact.row.State??null,location:location||'India',sourceNativeLocations:fact.geography.locations,
   sourceNativeCountry:fact.geography.sourceNativeCountry,sourceCountryEvidenceKind:fact.geography.kind,sourceCountryEvidence:fact.geography,
   sourceUrl:fact.url,link:fact.url,applyUrl:applyURL(fact.row),companyCareerPage:profile.listingURL,companyDomain:'quadeye.com',atsPlatform:'first-party-public-api',
   jobDescription:fact.own.Job_Description,sourceRawDescription:fact.own.Job_Description,sourceSchemaDescription:fact.posting.description,
   experienceRequired:fact.row.Work_Experience??null,employmentType:fact.row.Job_Type??null,requiredSkills:(fact.row.Required_Skills??'').split(',').map(value=>value.trim()).filter(Boolean),
   postingDate:fact.opened.raw,closingDate:fact.target.raw,sourceDatePrecision:fact.opened.precision,sourcePublicationDateUnavailable:fact.opened.iso===null,
   sourceDetailComplete:true,sourceDescriptionInspected:true,sourceFullDescriptionPresent:true,sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,
   nativeRoleClosingReconciled:true,applicationVisited:false,applicationSubmissionPerformed:false,
   nativeFacts:{nativeRecord:fact.row,nativeDetailRecord:fact.own,nativeJobPosting:fact.posting,nativeClosingRecord:closing.payload.data.find(row=>row.id===fact.row.id)},scrapedAt:now}
 })
 const observation={source:'quadeye',recordKind:'vacancy-rows',observedRecordCount:opening.records.length,observedVacancyCount:opening.records.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
 if(!complete)attachSourceObservationEvidence(jobs,observation)
 const audit={source:'quadeye',...(!complete?observation:{}),configuredScope:profile.scope,sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete,
  records:opening.records,nativeOpeningInventory:opening.payload,nativeClosingInventory:closing.payload,closingInventoryMatches:true,
  fullCriteriaJobs:facts.length,returnedJobs:jobs.length,observedGlobalRecords:opening.records.length,exclusions,countryHolds,criteriaHolds,
  sourceNativeCountriesAbsent:opening.payload.data.filter(row=>row.Country==null).length,generatedSchemaCountriesUsed:false,generatedSchemaDatesUsed:false,
  officeAuthority:before,detailProgram:detailProgram?profile.detailProgram:null,retainedResponses:structuredClone(io.receipts),publisherCodeExecuted:false,
  callerResultCapApplied:selected.length!==facts.length,verifiedAt:new Date().toISOString()}
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 jobs.forEach(job=>{job.nativeCollectionEvidence=audit})
 io.check()
 return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:profile.listingURL,
  firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:2,reportedTotal:complete&&!jobs.length?0:opening.records.length,
  indiaFacetCount:complete?facts.length:null,verifiedAt:audit.verifiedAt,reason:complete?'complete-current-configured-public-inventory':'configured-inventory-has-country-criteria-or-caller-cap-holds'})
}
