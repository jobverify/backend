import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import profile from './currentPublicationProfile.json' with {type:'json'}
import currentProfile from './currentPublication20261129.json' with {type:'json'}
import decemberProfile from './currentPublication20261206.json' with {type:'json'}
import {qualifyCurrentApplications} from './currentApplication20261207.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument,activeHead,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'

const HOME='https://www.techjays.com/',CAREERS=HOME+'careers'
const reviewedProfiles=[profile,currentProfile,decemberProfile]
const sha=value=>createHash('sha256').update(value).digest('hex')
const norm=value=>String(value).replace(/\s+/g,' ').trim()
const requireCurrent=(condition,message)=>{if(!condition)throw new Error('Techjays reviewed current publication: '+message)}
const one=(values,label)=>{requireCurrent(values.length===1,'expected one '+label);return values[0]}
const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right)
const roleSemantics=(publicationProfile,id)=>publicationProfile.nativeRoleSemantics
 ?one(publicationProfile.nativeRoleSemantics.filter(role=>role.id===id),'reviewed native role semantics'):null
const flatten=(node,result=[])=>{if(typeof node!=='string'){result.push(node);node.children.forEach(child=>flatten(child,result))}return result}
// Preserve inline emphasis boundaries: <strong>criteria</strong>: has no space
// before its colon. Only actual block elements and br separate native text.
const criteriaBlocks=new Set(['p','div','li','ul','ol','h1','h2','h3','h4','h5','h6'])
const criteriaContent=node=>typeof node==='string'?node:node.inert||node.tag==='script'?'':node.tag==='br'?'\n'
 :(criteriaBlocks.has(node.tag)?'\n':'')+node.children.map(criteriaContent).join('')+(criteriaBlocks.has(node.tag)?'\n':'')
const criteriaText=node=>norm(decodeNativeEntities(criteriaContent(node)))

export const isReviewedCurrentSurface=html=>{
 const doc=readNativeDocument(html),deployment=doc.nodes(node=>node.tag==='html')[0]?.attrs['data-dpl-id']
 // Only the exact retained six-card legacy board may use legacy extraction.
 // Missing or renamed current markers cannot establish a legacy deployment.
 if(deployment==='dpl_34wgz9pq9BqkVrEStnLUvWTVVJKV'&&sha(html)==='2da8f330f643e0e994fc0a0495cbf0c722288ce438d9c7bb3e6105774c7a2169')return false
 requireCurrent(activeHead(html).titles.some(title=>title==='Careers'||title==='Careers | Techjays'),'current careers page identity/deployment changed')
 return true
}

// Finite admission follows review of the original complete documents, native
// model, card filter/map/reveal, application module and all declared CSS/JS.
// Unknown role country cannot certify an India inventory. An explicitly bound
// role address can qualify that publication; arbitrary future cohorts cannot.
const documentEvidence=(page,url,publicationProfile=profile)=>{
 if(page?.status!==200)throw Object.assign(new Error('Techjays reviewed current publication: HTTP '+page?.status+' for '+url),{status:page?.status})
 requireCurrent(page.url===url,'final document identity changed: '+url)
 const expected=publicationProfile.documents.find(document=>document.url===url)
 requireCurrent(expected&&typeof page.html==='string'&&sha(page.html)===expected.sha256,'unreviewed complete original document: '+url)
 const headers=page.responseHeaders??page.headers??{}
 requireCurrent((headers['content-security-policy']??'')===expected.csp
  &&(headers['content-security-policy-report-only']??'')===expected.cspReportOnly,'response CSP changed: '+url)
 return{url,sha256:expected.sha256}
}

// Decode literal Flight packets as data; never evaluate publisher JavaScript.
export const readCurrentNativeJobs=(html,publicationProfile=profile)=>{
 const doc=readNativeDocument(html),chunks=[]
 for(const script of doc.nodes(node=>node.tag==='script'&&!node.attrs.src&&/self\.__next_f/.test(node.raw??''))){
  const source=script.raw,ast=parse(source,{ecmaVersion:'latest'})
  for(const statement of ast.body){
   const call=statement.type==='ExpressionStatement'?statement.expression:null
   requireCurrent(call?.type==='CallExpression'&&call.arguments.length===1,'nonliteral native Flight statement')
   const callee=source.slice(call.callee.start,call.callee.end)
   requireCurrent(['self.__next_f.push','(self.__next_f=self.__next_f||[]).push'].includes(callee),'native Flight carrier changed')
   const argument=JSON.parse(source.slice(call.arguments[0].start,call.arguments[0].end))
   requireCurrent(Array.isArray(argument),'native Flight packet is not an array')
   if(argument[0]===1){requireCurrent(argument.length===2&&typeof argument[1]==='string','native Flight data packet changed');chunks.push(argument[1])}
   else requireCurrent(argument.length===1&&argument[0]===0,'unsupported native Flight packet')
  }
 }
 const flight=chunks.join(''),occurrences=[...flight.matchAll(/"jobs":(\[)/g)]
 requireCurrent(occurrences.length===1,'native unfiltered jobs model is ambiguous or absent')
 const start=occurrences[0].index+'"jobs":'.length
 let depth=0,quoted=false,escaped=false,end=-1
 for(let cursor=start;cursor<flight.length;cursor++){
  const char=flight[cursor]
  if(quoted){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char==='"')quoted=false;continue}
  if(char==='"')quoted=true
  else if(char==='['||char==='{')depth++
  else if(char===']'||char==='}'){if(--depth===0){end=cursor+1;break}}
 }
 requireCurrent(end>start,'native jobs model is truncated')
 const jobs=JSON.parse(flight.slice(start,end))
 requireCurrent(jobs.length===publicationProfile.roles,'native cohort changed')
 return jobs.map(job=>{
  const expectedKeys=publicationProfile.nativeJobKeys??['id','title','slug','department','location','description','applyUrl','updatedAt']
  requireCurrent(JSON.stringify(Object.keys(job).sort())===JSON.stringify([...expectedKeys].sort()),'native job schema changed')
  requireCurrent(Number.isSafeInteger(job.id)&&job.id>0&&/^[\w-]+$/.test(job.slug)&&typeof job.title==='string'&&job.title.trim(),'native job identity malformed')
  if(publicationProfile.nativeRoleIdentity)requireCurrent(publicationProfile.nativeRoleIdentity.some(identity=>
   identity.id===job.id&&identity.title===job.title&&identity.slug===job.slug&&identity.publicToken===job.publicToken),'native identity tuple changed')
  const semantics=roleSemantics(publicationProfile,job.id)
  requireCurrent(semantics?same(job.location,semantics.location)&&same(job.department,semantics.department)
   :job.location===null&&job.department===null,'unreviewed native country or department model')
  let description=''
  if(semantics?.descriptionPresent===false)requireCurrent(job.description==='','native description changed from reviewed empty publication')
  else{
   requireCurrent(/^\$[\da-f]+$/.test(job.description),'native description reference changed')
   const marker=job.description.slice(1)+':T',at=flight.indexOf(marker)
   requireCurrent(at>=0&&flight.indexOf(marker,at+marker.length)===-1,'native full description reference ambiguous')
   const comma=flight.indexOf(',',at+marker.length),length=Number.parseInt(flight.slice(at+marker.length,comma),16)
   requireCurrent(Number.isSafeInteger(length)&&length>0&&length<1024*1024,'native full description byte length invalid')
   const bytes=Buffer.from(flight.slice(comma+1),'utf8').subarray(0,length);description=bytes.toString('utf8')
   requireCurrent(Buffer.byteLength(description)===length&&!description.includes('\uFFFD'),'native full description truncated')
  }
  const publicIdentity=job.publicToken??job.slug
  requireCurrent(typeof publicIdentity==='string'&&/^[\w-]+$/.test(publicIdentity)&&job.applyUrl==='https://hireflow.techjays.com/apply/'+publicIdentity,'native application identity changed')
  return{...job,description}
 })
}

export const readCurrentNativeRole=(page,job,publicationProfile=profile)=>{
 const doc=readNativeDocument(page.html,{sourceRanges:true}),article=one(doc.nodes(n=>n.tag==='article'),'active role article')
 const title=doc.text(one(doc.nodes(n=>n.tag==='h1',article),'active role title'))
 const semantics=roleSemantics(publicationProfile,job.id),descriptions=doc.nodes(n=>doc.hasClass(n,'blog-content'),article)
 let description=null
 if(semantics?.descriptionPresent===false)requireCurrent(descriptions.length===0&&job.description==='','reviewed empty native description changed')
 else description=one(descriptions,'complete active criteria')
 const schemas=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw))
 const schema=one(schemas.filter(value=>value['@type']==='JobPosting'),'native JobPosting')
 const sourceUrl=CAREERS+'/'+job.slug,jobDescription=description?(semantics?.criteriaRepresentation==='plaintext-dash-lists'?criteriaText(description):doc.text(description)):''
 const publicIdentity=job.publicToken??job.slug
 requireCurrent(typeof publicIdentity==='string'&&/^[\w-]+$/.test(publicIdentity)
  &&job.applyUrl==='https://hireflow.techjays.com/apply/'+publicIdentity,'native application identity changed')
 requireCurrent(title===job.title&&schema.title===job.title&&schema.url===sourceUrl,'title or canonical native role identity changed')
 requireCurrent(schema.hiringOrganization?.name==='Techjays'&&schema.hiringOrganization?.url===HOME
  &&schema.hiringOrganization?.['@id']===HOME+'#organization'&&schema.identifier?.name==='Techjays'
  &&schema.identifier.value===String(job.id),'native employer or numeric identity changed')
 requireCurrent((semantics?.jobLocation?same(schema.jobLocation,semantics.jobLocation):!Object.hasOwn(schema,'jobLocation'))
  &&(!semantics||same(schema.occupationalCategory??null,semantics.occupationalCategory))&&!Object.hasOwn(schema,'applicantLocationRequirements')
  &&!Object.hasOwn(schema,'jobLocationType'),'unreviewed native role country or workplace model')
 if(semantics){
  requireCurrent(same(job.location,semantics.location)&&same(job.department,semantics.department),'unreviewed native country or department model')
  const header=doc.nodes(n=>n.tag==='span'&&doc.hasClass(n,'careers-job-tag'),article).map(n=>doc.text(n))
  requireCurrent(same(header,[job.department?.name,job.location].filter(value=>value!=null)),'rendered role location or department disagrees with native model')
 }
 let renderedCriteria=norm(job.description)
 if(semantics?.criteriaRepresentation==='plaintext-dash-lists'){
  const lines=job.description.split(/\r?\n/),nativeItems=lines.filter(line=>/^\s*-\s+/.test(line)).map(line=>norm(line.replace(/^\s*-\s+/,'')))
  requireCurrent(nativeItems.length>0&&same(doc.nodes(n=>n.tag==='li',description).map(criteriaText),nativeItems),'native criteria list differs from rendered list')
  renderedCriteria=norm(lines.map(line=>line.replace(/^\s*-\s+/,'')).join('\n'))
 }
 const schemaDoc=readNativeDocument(schema.description),schemaCriteria=schemaDoc.text(schemaDoc.nodes(n=>n.tag==='root')[0])
 requireCurrent(jobDescription===renderedCriteria&&schemaCriteria===norm(job.description),'full native model, JSON-LD and rendered criteria disagree')
 const applications=doc.nodes(n=>n.tag==='a'&&/Apply for this role/.test(doc.text(n)),article)
 requireCurrent(applications.length===2&&applications.every(n=>n.attrs.href===job.applyUrl),'native applications disagree')
 requireCurrent(/^\d{4}-\d{2}-\d{2}$/.test(schema.datePosted),'native publisher date missing or changed')
 const sourceDescription=description?page.html.slice(description.sourceOpenEnd,description.sourceCloseStart):null
 if(description)requireCurrent(sourceDescription&&description.sourceCloseStart>description.sourceOpenEnd,'full original criteria HTML unavailable')
 const address=schema.jobLocation?.address,country=address?.addressCountry==='IN'?'India':null
 const experience=jobDescription.match(/\b(\d+)\s*\+\s*years?\b/i)
 return{source:'techjays',company:'Techjays',companyDomain:'techjays.com',companyCareerPage:CAREERS,
  jobId:publicIdentity,requisitionId:String(job.id),title:job.title,sourceUrl,applyUrl:job.applyUrl,link:job.applyUrl,
  country,city:country?address.addressLocality:null,location:job.location,
  remoteStatus:country&&/\bHybrid\b/.test(job.location??'')?'Hybrid':null,postingDate:schema.datePosted,datePosted:schema.datePosted,
  sourceCountryEvidence:country?{kind:'same-role-native-JobPosting-explicit-country',rawCountry:address.addressCountry,address}:null,
  updatedAt:job.updatedAt,jobDescription,sourceDescription,sourceDescriptionRaw:schema.description,
  experienceRequired:experience?experience[1]+'+ years':null,requiredSkills:[],publicExperienceChecked:!experience,
  sourceDetailComplete:false,sourceCriteriaObserved:Boolean(sourceDescription),sourceBrowserExecutionQualified:false,
  sourceNativeApplication:{url:job.applyUrl,activationVerified:false,allControlsQualified:false,submitted:false},
  sourceListingComplete:false,sourceCompanyScopeComplete:false,lifecycleCleanupAllowed:false,scrapedAt:new Date().toISOString()}
}

export const readReviewedCurrentPublication=async({homepage,careers,fetchPage,signal,onDiagnostic})=>{
 // Bind one complete document/asset cohort for the whole opening/closing read.
 // A known document from another reviewed deployment is not an alternative.
 const matches=(candidate,page,url)=>typeof page.html==='string'&&candidate.documents.some(document=>document.url===url&&document.sha256===sha(page.html))
 const publicationProfile=reviewedProfiles.find(candidate=>matches(candidate,homepage,HOME)&&matches(candidate,careers,CAREERS))
  ??reviewedProfiles.find(candidate=>matches(candidate,homepage,HOME))??profile
 const records=[],publications=[homepage,careers],evidence={source:'techjays',profile:publicationProfile.profile,completeInventory:false,boardInventoryComplete:false,
  companyScopeComplete:false,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,records,held:[],documents:[],assets:[]}
 const read=async url=>{signal?.throwIfAborted();const page=await fetchPage(url);signal?.throwIfAborted();return page}
 try{
  for(const page of publications)evidence.documents.push(documentEvidence(page,page===homepage?HOME:CAREERS,publicationProfile))
  const models=readCurrentNativeJobs(careers.html,publicationProfile)
  const board=readNativeDocument(careers.html),cards=board.nodes(n=>n.tag==='a'&&board.hasClass(n,'careers-job-card'))
  requireCurrent(cards.length===models.length&&new Set(cards.map(n=>n.attrs.href)).size===models.length,'not every advertised card was reconciled')
  for(const model of models){
   const card=one(cards.filter(n=>n.attrs.href==='/careers/'+model.slug),'native card for role')
   requireCurrent(board.text(one(board.nodes(n=>n.tag==='h3',card),'card title'))===model.title,'card/model title mismatch')
   const url=CAREERS+'/'+model.slug,page=await read(url)
   evidence.documents.push(documentEvidence(page,url,publicationProfile));publications.push(page);records.push(readCurrentNativeRole(page,model,publicationProfile))
  }
  const declared=new Set()
  for(const page of publications)for(const node of flatten(readNativeDocument(page.html).nodes(n=>n.tag==='root')[0])){
   const value=node.tag==='script'?node.attrs.src:node.tag==='link'&&node.attrs.rel==='stylesheet'?node.attrs.href:null
   if(value)declared.add(new URL(value,page.url).href)
  }
  requireCurrent(declared.size===publicationProfile.assets.length&&publicationProfile.assets.every(asset=>declared.has(asset.url)),'declared complete stylesheet/client cohort changed')
  for(const asset of publicationProfile.assets){
   const response=await read(asset.url)
   if(response?.status!==200)throw Object.assign(new Error('Techjays reviewed current publication: declared stylesheet/client HTTP '+response?.status+' for '+asset.url),{status:response?.status})
   requireCurrent(response?.status===200&&response.url===asset.url&&sha(response.html)===asset.sha256,'declared stylesheet/client HTTP, identity or original body changed: '+asset.url)
   evidence.assets.push({url:asset.url,sha256:asset.sha256})
  }
  const applications=await qualifyCurrentApplications({models,publicationProfile,fetchPage,signal})
  for(const document of evidence.documents)documentEvidence(await read(document.url),document.url,publicationProfile)
  if(applications){
   evidence.applicationContracts=applications.evidence
   for(const record of records){
    record.sourceNativeApplication=applications.proofs.get(Number(record.requisitionId))
    record.sourceDetailComplete=Boolean(record.sourceDescription)&&record.sourceNativeApplication.closingQualified
    record.sourceApplicationContractQualified=record.sourceNativeApplication.allControlsQualified
   }
  }
  evidence.boardInventoryComplete=true
  const unknownJobs=records.filter(record=>!record.country),jobs=records.filter(record=>record.country==='India'&&record.sourceDescription)
  for(const record of records){
   record.sourcePublicationClosingQualified=true
   record.sourceDetailClosingQualified=Boolean(record.sourceDescription)
   if(!jobs.includes(record))evidence.held.push({id:record.requisitionId,stage:'publication-qualification',reason:record.country?'native criteria unavailable':'native country unresolved'+(record.sourceDescription?'':'; native criteria unavailable')})
  }
  const diagnostic={source:'techjays',code:'incomplete_location_scope',unknownJobs,
   message:unknownJobs.length+' public Techjays roles have no verified role location; publishing '+jobs.length+' verified India roles while preserving prior vacancies.'}
  if(unknownJobs.length)onDiagnostic(diagnostic);signal?.throwIfAborted()
  if(!jobs.length)throw Object.assign(new Error(diagnostic.message),{code:diagnostic.code,diagnostic,nativeCollectionEvidence:evidence})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,configurable:true})
  if(applications)return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:true,
   listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:evidence.documents.length*2+evidence.assets.length+applications.evidence.documents.length+applications.evidence.assets.length,
   reportedTotal:models.length,indiaFacetCount:null,verifiedAt:new Date().toISOString(),
   reason:'public-native-criteria-and-application-contracts-reconciled;native-country-and-criteria-unresolved;company-scope-unresolved'})
  return jobs
 }catch(error){signal?.throwIfAborted();if(error&&typeof error==='object'&&!error.nativeCollectionEvidence)error.nativeCollectionEvidence=evidence;throw error}
}
