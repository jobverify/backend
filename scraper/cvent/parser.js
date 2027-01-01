import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,oneNative,nativeCountryName,nativeDate,plainNativeHTML} from '../../scraper-support/shared/nativeJobPosting.js'
import {createJibeScraper} from '../../scraper-support/shared/jibe.js'

export const SOURCE='cvent',COMPANY='Cvent',ORIGIN='https://careers.cvent.com',HOME=ORIGIN+'/',API=ORIGIN+'/api/jobs',BOARD=API+'?country=India&limit=100&page=1'
export const MAINTENANCE_CODE = 'CVENT_MAINTENANCE'
const ensure=(v,m)=>requireNative(v,'Cvent: '+m),object=v=>v&&typeof v==='object'&&!Array.isArray(v),roleURL=id=>ORIGIN+'/jobs/'+id+'?lang=en-us'
// Only normalize entities for comparing native payloads. Returned HTML stays exact.
const punctuation={rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',bull:'•',trade:'™',reg:'®',copy:'©',euro:'€',pound:'£',ge:'≥',shy:'\u00ad',middot:'·',deg:'°'}
const contentKey=html=>plainNativeHTML(String(html).replace(/&(rsquo|lsquo|rdquo|ldquo|bull|trade|reg|copy|euro|pound|ge|shy|middot|deg);/g,(_,name)=>punctuation[name])).replace(/\s+/g,'')
function readDate(value,{required=false}={}){if(value==null||value==='')return nativeDate(value,{required});ensure(typeof value==='string','Native date type changed');const p=nativeDate(value.replace(/\+0000$/,'Z'),{required});return{...p,raw:value}}
function applicationURL(value,id){const u=new URL(value);ensure(['https://indiacareers-cvent.icims.com','https://careers-cvent.icims.com'].includes(u.origin)&&!u.username&&!u.password&&!u.hash&&!u.search&&u.pathname==='/jobs/'+id+'/login','Native application identity changed');return u.href}

function verifyCareersHome(html) {
  const d = document(html)
  const [main] = d.nodes(node => node.tag === 'main')
  const title = d.nodes(node => node.tag === 'head')
    .flatMap(head => head.children.filter(node => node.tag === 'title'))
  if (title.length === 1 && norm(title[0].raw) === 'Cvent Careers' && main) {
    const heading = node => d.text(node).replaceAll('&rsquo;', "'").replaceAll('’', "'")
    const maintenance = d.nodes(node => node.tag === 'h1'
      && heading(node) === "We're currently experiencing technical difficulties.", main)
    const notice = d.nodes(node => node.tag === 'p'
      && d.text(node) === 'We apologize for the inconvenience.', main)
    if (maintenance.length === 1 && notice.length === 1) {
      throw Object.assign(new Error('Cvent careers is temporarily unavailable'), { code: MAINTENANCE_CODE })
    }
  }

  ensure(d.nodes(n => n.tag === 'h1' && d.text(n) === 'Join our Cvent Team').length === 1, 'Official careers brand changed')
  const clients = d.nodes(n => n.tag === 'script' && !n.attrs.src)
    .flatMap(n => [...n.raw.matchAll(/window\._jibe\s*=\s*(\{[^;]+\});/g)].map(m => JSON.parse(m[1])))
  ensure(clients.length === 1 && clients[0].cid === SOURCE, 'Official Jibe client binding missing')
  ensure(d.nodes(n => n.tag === 'a' && ['/jobs', ORIGIN + '/jobs?limit=100&page=1'].includes(n.attrs.href)).length > 0, 'Official jobs search link missing')
}

export function createSourceConfig({now=()=>new Date().toISOString()}={}){
 const current=Date.parse(now());ensure(Number.isFinite(current),'Observation clock invalid');const allowedDetails=new Set()
 function validateRow(data){ensure(object(data)&&/^\d{1,12}$/.test(data.req_id||'')&&data.slug===data.req_id&&data.language==='en-us'&&data.client_code===SOURCE&&data.hiring_organization===COMPANY&&typeof data.title==='string'&&norm(data.title),'Native listing identity missing');ensure(data.ats_code==='icims'&&data.searchable===true&&data.applyable===true&&data.internal===false,'Native role not public/searchable');ensure(data.country==='India'&&['IN','RS'].includes(data.country_code)&&typeof data.city==='string'&&data.city.trim()&&data.full_location===data.city+', India'&&data.location_name==='India-'+data.city,'Native written India location or known geocode shape changed');ensure(data.multipleLocations===false||data.multipleLocations==null,'Unreviewed multi-location listing');const posted=readDate(data.posted_date,{required:true});ensure(Date.parse(posted.iso)<=current,'Future native publication');ensure(typeof data.description==='string'&&plainNativeHTML(data.description).length>200,'Missing native feed role description');applicationURL(data.apply_url,data.req_id);return data}
 const config={source:SOURCE,companyName:COMPANY,boardURL:BOARD,sameReadIdentity:(a,b)=>a===b,expectedContentType:url=>new URL(url).pathname==='/api/jobs'?'application/json':'text/html',
  validateURL(value){if(value===HOME||allowedDetails.has(value))return;const u=new URL(value);ensure(u.origin===ORIGIN&&!u.username&&!u.password&&!u.hash&&u.pathname==='/api/jobs'&&u.searchParams.size===3&&u.searchParams.get('country')==='India'&&u.searchParams.get('limit')==='100'&&/^[1-9]\d{0,2}$/.test(u.searchParams.get('page')||''),'Unqualified native listing/detail read')},
  handoffs:[{url:HOME,verify:verifyCareersHome}],
  parseListing(raw,url){const p=JSON.parse(raw),page=Number(new URL(url).searchParams.get('page'));ensure(object(p)&&Array.isArray(p.jobs)&&Number.isSafeInteger(p.totalCount)&&p.totalCount>=0&&p.totalCount<=10000&&p.count===p.jobs.length,'Native jobs envelope/count missing');ensure(p.jobs.length===Math.min(100,Math.max(0,p.totalCount-(page-1)*100)),'Native pagination ended before reported total');const records=[],errors=[];for(const item of p.jobs){try{const data=validateRow(item?.data),url=roleURL(data.req_id);allowedDetails.add(url);records.push({id:data.req_id,title:norm(data.title),url,locations:[data.full_location],countries:['India'],nativeJibeRecord:data})}catch(e){errors.push({message:e.message,rawCandidate:item?.data??item})}}return{pageNumber:page,lastPage:Math.max(1,Math.ceil(p.totalCount/100)),reportedTotal:p.totalCount,observedRows:p.jobs.length,records,errors,nextURL:page*100<p.totalCount?API+'?country=India&limit=100&page='+(page+1):null,terminationKnown:true}},
  pageFingerprint:p=>JSON.stringify(p.records.map(r=>[r.id,r.title,r.nativeJibeRecord])),candidateForIndia:()=>true,
  async parseDetail(html,row){const d=document(html),bases=d.nodes(n=>n.tag==='base');ensure(!bases.length||bases.length===1&&Object.keys(bases[0].attrs).length===1&&bases[0].attrs.href==='/','Unreviewed native role base URL');const p=oneNative(d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw)).filter(p=>p['@type']==='JobPosting'),'Cvent JobPosting'),r=row.nativeJibeRecord;ensure(p.url===row.url&&norm(p.title)===row.title&&p.hiringOrganization?.name===COMPANY&&p.hiringOrganization.sameAs===ORIGIN,'Official role/native identity conflict');const scripts=d.nodes(n=>n.tag==='script'&&!n.attrs.src).flatMap(n=>{const m=/^\s*window\.jobDescriptionConfig\s*=\s*(\{[\s\S]*\});\s*$/.exec(n.raw);return m?[JSON.parse(m[1])]:[]}),job=oneNative(scripts,'Cvent role configuration').job;ensure(object(job),'Missing native role configuration');for(const key of['slug','req_id','client_code','title','country','country_code','city','postal_code','street_address','full_location','language','hiring_organization','ats_code','posted_date','apply_url','searchable','applyable','internal'])ensure(job[key]===r[key],'Listing/detail '+key+' conflict');ensure(typeof p.description==='string'&&plainNativeHTML(p.description).length>200&&job.description===p.description&&contentKey(p.description)===contentKey(r.description),'Native full role descriptions missing or conflicting');ensure(!/\b(?:this (?:job|position) is no longer available|position has been filled)\b/i.test(plainNativeHTML(p.description)),'Native role visibly closed');const locations=Array.isArray(p.jobLocation)?p.jobLocation:[p.jobLocation];ensure(locations.length===1&&object(locations[0]?.address),'Ambiguous native typed locations');const a=locations[0].address;ensure(nativeCountryName(a.addressCountry)==='India'&&a.addressLocality===r.city&&a.postalCode===r.postal_code&&a.streetAddress===r.street_address,'Native JobPosting/written location conflict');const posted=readDate(p.datePosted,{required:true}),closing=readDate(p.validThrough);ensure(p.datePosted===r.posted_date&&Date.parse(posted.iso)<=current&&(!closing.iso||closing.iso>=posted.iso),'Native publication/expiry invalid');
   // Reuse the existing ATS mapper on this validated row without an extra GET.
   const mapped=await createJibeScraper({source:SOURCE,companyName:COMPANY,baseUrl:ORIGIN,pageSize:1,maxPages:1,now}).run({fetchJson:async()=>({jobs:[{data:r}],totalCount:1})}),shared=oneNative(mapped,'shared Jibe normalized role');ensure(shared.jobId===row.id&&shared.sourceUrl===row.url&&shared.country==='India'&&shared.city===a.addressLocality&&shared.applyUrl===r.apply_url,'Shared Jibe identity/location conflict');
   return{id:row.id,title:row.title,sourceURL:row.url,nativeListingRecord:r,nativeJibeRecord:r,nativeRoleConfig:job,nativeJobPosting:p,nativeJobPostingIdentifier:null,nativeHiringOrganization:p.hiringOrganization,nativeCountryAddresses:[{raw:a,country:'India',nativeCountryRaw:a.addressCountry}],nativeVisibleLocationTexts:[],nativeSchemaDescription:p.description,nativeVisibleDescriptionHTML:null,nativeDescriptionOrigin:'official-role JobPosting JSON-LD corroborated by native role configuration and jobs API;not rendered HTML',nativePostedDate:posted,nativeValidThrough:closing,nativeApplicationURL:applicationURL(r.apply_url,row.id),sourceRequisitionID:r.req_id,sharedJibeNormalizationUsed:true,sharedJibeNormalizedFields:{department:shared.department,employmentType:shared.employmentType,remoteStatus:shared.remoteStatus,minimumQualification:job.qualifications??null},countryEvidence:{primary:'official-role-JobPosting.addressCountry',nativeWrittenCountry:r.country,nativeMachineCountryCode:r.country_code,nativeLatitude:r.latitude,nativeLongitude:r.longitude,feedMachineCodeConflict:r.country_code!=='IN',geocoordinatesUsedForCountryOrCity:false,allTypedAndWrittenRoleLocationsReconcile:true},applicationsVisited:false,firstEverPublication:null,legalEmployer:null,sourceScopeComplete:false}
  },
 }
 return config
}
