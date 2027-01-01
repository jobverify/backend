import {document,decode,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,plainNativeHTML,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import { confirmsEightfoldLocationSearch, declaredEightfoldSearchClient, eightfoldIndiaSearchURL, hasEightfoldDistanceSearchFilters } from '../../scraper-support/shared/eightfoldLocationSearch.js'
export const SOURCE='arcadis',COMPANY='Arcadis',ORIGIN='https://jobs.arcadis.com',DOMAIN='arcadis.com',CORPORATE='https://careers.arcadis.com/locations/in/',BOARD=ORIGIN+'/careers?location=India&domain=arcadis.com'
export const searchURL=start=>ORIGIN+'/api/pcsx/search?domain='+DOMAIN+'&query=&location=&start='+start+'&num=10',detailURL=id=>ORIGIN+'/api/pcsx/position_details?position_id='+id+'&domain='+DOMAIN+'&hl=en'
export const indiaSearchURL = start => eightfoldIndiaSearchURL(ORIGIN, DOMAIN, start)
const ensure=(v,m)=>requireNative(v,'Arcadis: '+m),object=v=>v&&typeof v==='object'&&!Array.isArray(v),text=v=>typeof v==='string'&&v.trim().length>0
function payload(raw){const p=JSON.parse(raw);ensure(object(p)&&p.status===200&&object(p.data),'Native public envelope missing');ensure(object(p.error)&&Object.keys(p.error).every(k=>['message','body'].includes(k))&&Object.values(p.error).every(v=>v===''),'Native upstream error');ensure(p.metadata==null||object(p.metadata)&&(!Object.hasOwn(p.metadata,'isFallback')||p.metadata.isFallback===false),'Native fallback response');return p}
const writtenIndia=l=>/(?:^|,)\s*India\s*$/i.test(l),typedIndia=l=>/(?:^|,)\s*IN\s*$/.test(l)
function pairedWorksites(role) {
  if (!Array.isArray(role.locations) || !Array.isArray(role.standardizedLocations)
    || role.locations.length !== role.standardizedLocations.length) return null
  return role.locations.map((label, index) => JSON.stringify([label, role.standardizedLocations[index]])).sort()
}

export function createSourceConfig({now=()=>new Date().toISOString(), indiaSearch=true}={}){
 const current=Date.parse(now());ensure(Number.isFinite(current),'Invalid observation clock');const allowedDetails=new Set()
 const listingURL = indiaSearch ? indiaSearchURL : searchURL
 let clientURL
 const handoffs = [
   {url:CORPORATE,verify(html){ensure(document(html).nodes(n=>n.tag==='a'&&n.attrs.href===BOARD).length>0,'Current official India-to-native portal link missing')}},
   {url:BOARD,verify(html){
     for(const id of['branding-data','pcsx-data']){
       const matches=[...html.matchAll(new RegExp('<code\\b[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/code>','g'))]
       ensure(matches.length===1,'Native literal tenant model missing')
       const model=JSON.parse(decode(matches[0][1]));ensure(object(model)&&model.domain===DOMAIN,'Native model tenant mismatch')
     }
     const doc=document(html)
     ensure(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'&&n.attrs.href===BOARD).length===1,'Native public board canonical changed')
     if (indiaSearch) {
       clientURL=declaredEightfoldSearchClient(doc, BOARD)
       ensure(clientURL, 'The official board does not declare one current careers search client')
     }
   }},
 ]
 if (indiaSearch) handoffs.push({
   get url() { return clientURL },
   verify(script) { ensure(confirmsEightfoldLocationSearch(script), 'The published client did not confirm its location search and pagination') },
 })
 return{source:SOURCE,companyName:COMPANY,boardURL:listingURL(0),handoffs,
  detailConcurrency:indiaSearch?4:1,recheckAllListingPages:indiaSearch,
  expectedContentType:url=>url===clientURL?'text/javascript':new URL(url).pathname.startsWith('/api/')?'application/json':'text/html',sameReadIdentity:(a,b)=>a===b,
  validateURL(value){if(value===CORPORATE||value===BOARD||value===clientURL||allowedDetails.has(value))return;const u=new URL(value),start=u.searchParams.get('start');ensure(u.href===value&&!u.username&&!u.password&&!u.hash&&/^(?:0|[1-9]\d*)$/.test(start||'')&&Number(start)<=3000&&Number(start)%10===0&&value===listingURL(Number(start)),'Unqualified native public read')},
  parseListing(raw,url){const p=payload(raw),d=p.data,start=Number(new URL(url).searchParams.get('start'));ensure(indiaSearch?hasEightfoldDistanceSearchFilters(d):object(d.appliedFilters)&&Object.keys(d.appliedFilters).length===0,'Native listing filter or ordering changed');ensure(d.resultsMetaData?.usedFuzzSearch===false,'Native listing fallback/fuzzy search');ensure(Number.isSafeInteger(d.count)&&d.count>=0&&d.count<=3000&&Array.isArray(d.positions),'Native count/positions missing');ensure(d.positions.length===Math.min(10,Math.max(0,d.count-start)),'Native 10-row page truncated');const pageNumber=start/10+1,lastPage=Math.max(1,Math.ceil(d.count/10));ensure(pageNumber<=lastPage,'Native page beyond inventory');const ids=new Set(),records=d.positions.map(r=>{
    ensure(object(r)&&Number.isSafeInteger(r.id)&&r.id>0&&!ids.has(r.id)&&text(r.name)&&text(r.displayJobId)&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(r.displayJobId)&&text(r.atsJobId),'Invalid/duplicate native role identity');ids.add(r.id);ensure(r.positionUrl==='/careers/job/'+r.id&&Array.isArray(r.locations)&&r.locations.length>0&&r.locations.length<=32&&r.locations.every(text)&&Array.isArray(r.standardizedLocations)&&r.standardizedLocations.length===r.locations.length&&r.standardizedLocations.every(text),'Native public URL/location evidence missing');const url=detailURL(r.id);allowedDetails.add(url);return{id:String(r.id),title:r.name,url,locations:r.locations,rawNative:r}
   });return{pageNumber,lastPage,reportedTotal:d.count,observedRows:records.length,records,nextURL:pageNumber<lastPage?listingURL(start+10):null,terminationKnown:pageNumber===lastPage}
  },
  pageFingerprint(page) {
    const rows=page.records.map(({rawNative:r})=>({id:r.id,displayJobId:r.displayJobId,name:r.name,
      worksites:indiaSearch?pairedWorksites(r):[r.locations,r.standardizedLocations],postedTs:r.postedTs,
      creationTs:r.creationTs,atsJobId:r.atsJobId,positionUrl:r.positionUrl}))
    if (indiaSearch) rows.sort((left,right)=>left.id-right.id)
    return JSON.stringify({total:page.reportedTotal,lastPage:page.lastPage,rows})
  },
  candidateForIndia:r=>r.locations.some(writtenIndia)||r.rawNative.standardizedLocations.some(typedIndia),
  parseDetail(raw,row){const p=payload(raw),d=p.data,r=row.rawNative;ensure(d.id===r.id&&d.name===r.name&&d.atsJobId===r.atsJobId&&d.displayJobId===r.displayJobId,'Native detail/listing role identity conflict');ensure(JSON.stringify(pairedWorksites(d))===JSON.stringify(pairedWorksites(r)),'Native detail/listing location conflict');ensure(d.positionUrl===r.positionUrl&&d.publicUrl===ORIGIN+r.positionUrl,'Native canonical public role conflict');ensure(Number.isSafeInteger(d.postedTs)&&d.postedTs>0&&d.postedTs*1000<=current&&d.postedTs===r.postedTs,'Native publication timestamp missing/future/conflicting');ensure(d.creationTs==null||Number.isSafeInteger(d.creationTs)&&d.creationTs>0&&d.creationTs*1000<=current,'Native creation timestamp invalid');ensure(Array.isArray(d.efcustomTextExternallyPostedDate)&&d.efcustomTextExternallyPostedDate.length===1&&nativeDate(d.efcustomTextExternallyPostedDate[0],{required:true}).iso.slice(0,10)===new Date(d.postedTs*1000).toISOString().slice(0,10),'Native external publication calendar conflict');ensure(text(d.jobDescription)&&plainNativeHTML(d.jobDescription).length>=180&&/\bArcadis\b/i.test(plainNativeHTML(d.jobDescription)),'Full native role description/brand missing');const india=[]
   for(let i=0;i<d.locations.length;i++){const label=d.locations[i],std=d.standardizedLocations[i],written=writtenIndia(label),iso=typedIndia(std);if(!written&&!iso)continue;ensure(written&&iso,'Native written/standardized country conflict');const parts=std.split(',').map(v=>v.trim()),visible=label.split(',').map(v=>v.trim()),city=parts.length>=3&&visible.length>=2?visible[0]:null;india.push({location:label,nativeStandardizedLocation:std,country:'India',nativeCountryCode:'IN',city,nativeStandardizedCity:parts.length>=3?parts[0]:null,localityAliasEquivalenceKnown:!city||norm(city).toLowerCase()===norm(parts[0]).toLowerCase(),regionOrCountryOnly:parts.length<3})}
   ensure(india.length>0,'No corroborated India detail location');const action=d.positionUserActions?.applyAction;ensure(object(action)&&action.status==='link_off'&&text(action.applyUrl),'Native external application entry unavailable');const app=new URL(action.applyUrl);ensure(app.href===action.applyUrl&&app.origin==='https://ebcs.fa.em2.oraclecloud.com'&&!app.username&&!app.password&&!app.hash&&app.pathname==='/hcmUI/CandidateExperience/en/sites/CX_1/job/'+d.displayJobId&&app.search==='?src=Eightfold','Native application/requisition identity conflict');return{id:row.id,title:row.title,sourceURL:d.publicUrl,nativeApplicationURL:action.applyUrl,nativeListingRecord:row,nativeDetail:d,nativeEnvelope:p,indiaLocations:india,sourceScopeComplete:false,applicationsVisited:false,originalFirstPublication:null}
  },
 }
}
