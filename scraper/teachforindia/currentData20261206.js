import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {activeScripts,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const LANDING='https://www.teachforindia.org/work-with-us',BOARD='https://teachforindia.my.salesforce-sites.com/careers',ORIGIN=new URL(BOARD).origin
const CONTACTS='https://www.teachforindia.org/contact-us'
const REVIEWED_OFFICES={
 'Mumbai (Regd. Office)':'Teach For India Godrej One, 2nd Floor, Pirojshanagar, Eastern Express Highway, Vikhroli (East), Mumbai, Maharashtra - 400079',
 Ahmedabad:'Teach For India Bungalow number 443/A/4, Near Lav Kush Society, Nava Vadaj, Ahmedabad, Gujarat - 380013',
 Bengaluru:'Teach For India Workplace 2 - 3794, 7th Main Road, HAL 2nd Stage, Motappapalya, Indiranagar, Bengaluru, Karnataka - 560038',
 Chennai:'Teach For India, No.20/1 Vaigai Colony,12th Avenue, Ashok Nagar, Chennai -600083. Tamilnadu.',
 Hyderabad:'Teach For India No. 8-2-686/B/1/7/A, Plot No. 7, 1st Floor, Above Casablanca Home Décor,Bhavani Nagar, Banjara Hills, Road No.12 Hyderabad, Telangana - 500034.',
 Kolkata:'Teach For India Chatterjee International Centre Room 901, 9th Floor, 33 A, Jawaharlal Nehru Rd, Kolkata, West Bengal 700071.',
 'New Delhi':'Teach For India N-23, Second Floor Green Park Extn. New Delhi - 110016',
 Pune:'Teach For India Office Number 306, 3rd Floor, Amar Avinash Corporate City CTS number 11-1/5 Bund Garden Road Pune, Maharashtra - 411001',
}
const FIELDS={Position_Summary__c:'Position Summary',Team_Overview__c:'Team Overview',Responsibilities__c:'Responsibilities',Additional_Responsibilities__c:'Additional Responsibilities',Knowledge_skills_and_abilities__c:'Knowledge and Technical Skills',Competencies_and_Abilities__c:'Competencies and Abilities',Values_and_Midssets__c:'Values and Mindsets',Education_and_Experience__c:'Education and Experience',Minimum_Qualification_Skill_Competency__c:'Minimum Qualifications, Experiences and Expectations',Preferred_Qualification_Skill_Competency__c:'Preferred Qualifications, Experiences and Expectations'}
const failure=message=>Object.assign(Error('Teach For India current native data: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)}
const nativeText=html=>{const d=readNativeDocument(String(html??''));return d.text(d.nodes(n=>n.tag==='root')[0])}
export function readCurrentTfiOffices(html){
 const d=readNativeDocument(html),blocks=d.nodes(n=>d.hasClass(n,'contact_us_text')),offices={}
 need(d.nodes(n=>n.tag==='title'&&n.raw==='Contact US').length===1&&blocks.length===Object.keys(REVIEWED_OFFICES).length,'Current employer office page identity/count changed')
 for(const block of blocks){
  const labels=d.nodes(n=>d.hasClass(n,'bold'),block),addresses=d.nodes(n=>d.hasClass(n,'small-text'),block)
  need(labels.length===1&&addresses.length===1,'Current employer office address structure changed')
  const label=d.text(labels[0]),address=d.text(addresses[0])
  need(Object.hasOwn(REVIEWED_OFFICES,label)&&address===REVIEWED_OFFICES[label],'Current employer office address changed or conflicts')
  const city=label==='Mumbai (Regd. Office)'?'Mumbai':label==='New Delhi'?'Delhi':label
  need(!offices[city],'Duplicate employer office city')
  offices[city]={city,officeLabel:label,address,surface:CONTACTS,country:'India',kind:'inferred-from-current-employer-address'}
 }
 return offices
}
function literal(html,name){
 const values=[]
 for(const code of activeScripts(html)){
  let ast;try{ast=parse(code,{ecmaVersion:'latest'})}catch{continue}
  for(const statement of ast.body)if(statement.type==='VariableDeclaration')for(const declaration of statement.declarations)if(declaration.id.type==='Identifier'&&declaration.id.name===name){
   const node=declaration.init;need(node,'Native data declaration has no value: '+name)
   if(node.type==='Literal')values.push(node.value)
   else{need(['ObjectExpression','ArrayExpression'].includes(node.type),'Native data declaration is not a literal: '+name);try{values.push(JSON.parse(code.slice(node.start,node.end)))}catch{throw failure('Native data is not JSON: '+name)}}
  }
 }
 need(values.length===1,'Active native data declaration missing or ambiguous: '+name);return values[0]
}
const member=(node,object,property)=>node?.type==='MemberExpression'&&!node.computed&&node.object?.name===object&&node.property?.name===property
export function verifyCurrentTfiClient(code,detail=false){
 let ast;try{ast=parse(code,{ecmaVersion:'latest'})}catch{throw failure('Current public client is not parseable')}
 const name=detail?'tfiDesc':'tfiCareersPage',left=detail?'jobDescription':'recentlyPostedJobs',right=detail?'jobDes':'jobs'
 const calls=ast.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'&&member(n.expression.callee,'appTfi','controller')&&n.expression.arguments[0]?.value===name).map(n=>n.expression)
 need(calls.length===1&&calls[0].arguments[1]?.type==='FunctionExpression'&&calls[0].arguments[1].params[0]?.name==='$scope','Current controller binding changed')
 const assignments=calls[0].arguments[1].body.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&member(n.expression.left,'$scope',left)).map(n=>n.expression)
 need(assignments.length===1&&assignments[0].right.type==='Identifier'&&assignments[0].right.name===right,'Current native data is not bound to the job controller')
 return true
}
const clientUrl=(d,name)=>{
 const scripts=d.nodes(n=>n.tag==='script'&&n.attrs.src&&new RegExp('^/careers/resource/\\d+/'+name+'$').test(n.attrs.src));need(scripts.length===1,'Current declared client missing or ambiguous: '+name);return new URL(scripts[0].attrs.src,ORIGIN).href
}
export function readCurrentTfiInventory(html,offices={}){
 const d=readNativeDocument(html)
 need(d.nodes(n=>n.attrs['ng-app']==='TfiCareers').length===1&&d.nodes(n=>n.attrs['ng-controller']==='tfiCareersPage').length===1,'Current public careers controller absent')
 need(d.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers/job?id={{values.Id}}').length===1&&d.nodes(n=>n.attrs['ng-repeat']==='values in recentlyPostedJobs[key]').length===1,'Native job map is not bound to the current role template')
 need(literal(html,'portal')==='Careers','Current page is not the public careers portal')
 const map=literal(html,'jobs');need(map&&typeof map==='object'&&!Array.isArray(map)&&Object.values(map).every(Array.isArray),'Native jobs map shape changed')
 const rows=Object.values(map).flat(),ids=new Set(),jobs=[];need(rows.length<=100,'Current inventory exceeds bounded read limit')
 for(const row of rows){
  need(!Object.keys(row).some(key=>/country|countries|workplace|worksite|address|^(?:City|State)__c$/i.test(key)),'Unreviewed native country or workplace fields')
  need(/^[A-Za-z0-9]{18}$/.test(row.Id??'')&&typeof row.Job_Description_Frontend_Name__c==='string'&&row.Job_Description_Frontend_Name__c.trim()&&typeof row.Location__c==='string'&&row.Location__c&&row.Vertical__c&&row.Designation__c&&!ids.has(row.Id),'Invalid/duplicate native role identity or geography');ids.add(row.Id)
  need(row.attributes?.type==='Job_Description__c'&&row.attributes.url?.endsWith('/Job_Description__c/'+row.Id),'Native role record identity changed')
  const sourceUrl=BOARD+'/job?id='+row.Id,cities=row.Location__c.split(';').map(x=>x.trim()),india=cities.every(c=>Object.hasOwn(offices,c))
  jobs.push({jobId:row.Id,title:row.Job_Description_Frontend_Name__c.trim(),department:row.Vertical__c,designation:row.Designation__c,nativeLocation:row.Location__c,location:cities.join(', ')+(india?', India':''),city:india&&cities.length===1?cities[0]:null,country:india?'India':null,sourceNativeCountry:null,sourceCountryEvidence:india?{kind:'inferred-from-current-employer-address',addresses:cities.map(c=>offices[c]),reason:'Every native city matches a current employer office with a reviewed Indian state or Delhi and postal address'}:null,sourceUrl,applyUrl:sourceUrl,sourceNativeListing:row})
 }
 return{jobs,clientUrl:clientUrl(d,'TfiCareer')}
}
export function readCurrentTfiDetail(html,job){
 const d=readNativeDocument(html),data=literal(html,'jobDes'),portal=literal(html,'type')
 need(!Object.keys(data).some(key=>/country|countries|workplace|worksite|address|^(?:City|State)__c$/i.test(key)),'Unreviewed native country or workplace fields')
 need(portal==='','Detail is not the current public careers portal')
 for(const [field,value]of [['Id',job.jobId],['Job_Description_Frontend_Name__c',job.title],['Location__c',job.nativeLocation],['Vertical__c',job.department],['Designation__c',job.designation]])need(String(data[field]??'').trim()===value,'Native detail identity/geography mismatch: '+field)
 need(data.attributes?.type==='Job_Description__c'&&data.attributes.url?.endsWith('/Job_Description__c/'+job.jobId),'Native detail record identity changed')
 need(d.nodes(n=>n.attrs['ng-app']==='TfiJD').length===1&&d.nodes(n=>n.attrs['ng-controller']==='tfiDesc').length===1,'Current native detail controller missing')
 need(d.nodes(n=>n.tag==='md-button'&&n.attrs['ng-click']==='emailPop();'&&d.text(n)==='Apply Now').length>0,'Current public application control missing')
 const bound=d.nodes(n=>n.attrs['ng-bind-html']?.startsWith('jobDescription.')).map(n=>n.attrs['ng-bind-html'].slice('jobDescription.'.length))
 need(isDeepStrictEqual([...new Set(bound)].sort(),Object.keys(FIELDS).sort())&&bound.length===Object.keys(FIELDS).length,'Native criteria bindings changed')
 const fields=Object.fromEntries(Object.keys(FIELDS).map(k=>[k,nativeText(data[k])]))
 need(fields.Position_Summary__c.length>50&&fields.Responsibilities__c.length>50&&['Minimum_Qualification_Skill_Competency__c','Preferred_Qualification_Skill_Competency__c','Education_and_Experience__c'].some(k=>fields[k].length>30),'Full native role criteria missing')
 const description=Object.entries(FIELDS).filter(([key])=>fields[key]).map(([key,label])=>label+'\n'+fields[key]).join('\n\n')
 return{jobDescription:description,sourceDescription:description,sourceDetailComplete:true,sourceDetailStatus:'full',sourceNativeDetail:data,sourceNativeFields:fields,employmentType:job.designation==='Intern'?'Internship':null,minimumQualification:fields.Minimum_Qualification_Skill_Competency__c||null,preferredQualification:fields.Preferred_Qualification_Skill_Competency__c||null,detailClientUrl:clientUrl(d,'tfiJds')}
}
export async function runCurrentTfi(options={}){
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),audit={source:'teachforindia',originalResponses:[],observedRows:0,fullDescriptions:0,heldVacancies:[],complete:false},denied=new Map()
 const read=async url=>{
  options.signal?.throwIfAborted();const origin=new URL(url).origin;if(denied.has(origin))throw denied.get(origin)
  let response
  if(options.fetchPage)response=await options.fetchPage(url)
  else{const r=await fetch(url,{method:'GET',redirect:'manual',credentials:'omit',signal:options.signal??AbortSignal.timeout(15000),headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',Accept:'text/html,text/javascript'}});response={status:r.status,url:r.url,headers:Object.fromEntries(r.headers),html:await r.text()}}
  const r={...response,url:response.url??url,headers:response.headers??{},html:response.html??response.body??''};audit.originalResponses.push({url:r.url,status:r.status,headers:r.headers})
  const location=Object.entries(r.headers).find(([k])=>k.toLowerCase()==='location')?.[1]??''
  if([401,403,406,407,429,451].includes(r.status)||Object.entries(r.headers).some(([k,v])=>k.toLowerCase()==='cf-mitigated'&&v==='challenge')||/challenge-platform|<title>\s*Just a moment|\/sitecaptcha\.html/i.test(r.html+' '+location)){
   const error=Object.assign(failure('Public access denied'),{failureKind:'blocked_or_access_denied',status:r.status,url:r.url,headers:r.headers,originalResponse:r,nativeCollectionEvidence:audit});denied.set(origin,error);throw error
  }
  need(r.status===200&&r.url===url,'Unexpected original HTTP response '+r.status+' '+r.url);return r.html
 }
 const landing=readNativeDocument(await read(LANDING));need(landing.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&landing.text(n)==='VIEW STAFF OPENINGS').length===1,'Active current employer staff handoff absent')
 need(landing.nodes(n=>n.tag==='a'&&new URL(n.attrs.href||'',LANDING).href===CONTACTS&&landing.text(n)==='Contact Us').length===1,'Current employer contact authority missing or ambiguous')
 const offices=readCurrentTfiOffices(await read(CONTACTS));audit.countryEvidence={nativeCountryPresent:false,kind:'inferred-from-current-employer-address',offices}
 const inventory=readCurrentTfiInventory(await read(BOARD),offices);audit.observedRows=inventory.jobs.length
 verifyCurrentTfiClient(await read(inventory.clientUrl));const jobs=[];let detailClient
 for(const listing of inventory.jobs){
  try{
   const detail=readCurrentTfiDetail(await read(listing.sourceUrl),listing)
   if(!detailClient){verifyCurrentTfiClient(await read(detail.detailClientUrl),true);detailClient=detail.detailClientUrl}else need(detail.detailClientUrl===detailClient,'Detail clients differ within current inventory')
   audit.fullDescriptions++
   need(listing.country==='India','Native location does not establish an India country: '+listing.nativeLocation)
   need(listing.department!=='The Circle','Native employer scope requires separate qualification: The Circle')
   jobs.push({...listing,...detail,source:'teachforindia',company:'Teach For India',link:listing.applyUrl,scrapedAt:at,companyCareerPage:LANDING,companyDomain:'teachforindia.org',atsPlatform:'salesforce-sites'})
  }catch(error){audit.heldVacancies.push({jobId:listing.jobId,title:listing.title,location:listing.nativeLocation,reason:error.message});if(error.failureKind==='blocked_or_access_denied')throw error}
 }
 const closing=readCurrentTfiInventory(await read(BOARD),offices);audit.openingClosingMatch=isDeepStrictEqual(closing,inventory)
 if(!audit.openingClosingMatch)audit.heldVacancies.push({reason:'Opening and closing native inventories differ'})
 audit.complete=audit.openingClosingMatch&&audit.heldVacancies.length===0;audit.lifecycleCleanupAllowed=audit.complete
 if(!audit.complete)for(const job of jobs){job.sourceScopeComplete=false;job.lifecycleCleanupAllowed=false}
 attachInventoryEvidence(jobs,{status:audit.complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:BOARD,firstParty:true,listingComplete:audit.complete,pagesFetched:2,reportedTotal:inventory.jobs.length,indiaFacetCount:audit.complete?jobs.length:null,verifiedAt:at,lifecycleCleanupAllowed:audit.complete,reason:audit.complete?'current-native-job-map-full-criteria-and-closing-inventory':'current-native-inventory-retains-specific-country-detail-or-scope-holds'})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});return jobs
}
