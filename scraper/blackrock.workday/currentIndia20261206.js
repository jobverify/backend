import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {parseEightfoldJson} from '../../scraper-support/utils/recruitmentEightfoldData.js'
import {readCurrentTalentBrewProtocol,currentTalentBrewCriteria} from './currentProtocol20261206.js'
export const SEARCH_CLIENT='https://tbcdn.talentbrew.com/js/client/search.js',SEARCH_CORE='https://tbcdn.talentbrew.com/bundles/tb-corepack.js'
export const APAC='https://careers.blackrock.com/students-and-graduates-apac',STUDENTS='https://careers.blackrock.com/category/students-and-graduates-jobs/45831/9022304/1'
const ORIGIN='https://careers.blackrock.com',INDEX=ORIGIN+'/search-jobs'
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('BlackRock current India inventory: '+message),{softFailure:true,abortRetries:true,failureKind:'coverage_gap',lifecycleCleanupAllowed:false})}
const one=(nodes,label)=>{need(nodes.length===1,'Missing or ambiguous '+label);return nodes[0]}
const doc=html=>{const d=readNativeDocument(html);need(!d.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')).length,'Unreviewed native navigation');return d}
const scope=(d,id)=>one(d.nodes(n=>n.attrs.id===id),id).attrs
const india=d=>one(d.nodes(n=>n.tag==='input'&&n.attrs['data-display']==='India'&&n.attrs['data-facet-type']==='2'),'India country facet').attrs
const integer=value=>{need(typeof value==='string'&&/^\d+$/.test(value),'Non-integer native count');return Number(value)}
const classed=(n,name)=>(n.attrs.class??'').split(/\s+/).includes(name)
function query(protocol,result,filters,facet,page=1,next=null){
 const mapped=currentTalentBrewCriteria(protocol,result,filters,facet),params=new URLSearchParams(mapped.parameters)
 params.set('CurrentPage',String(page))
 if(next?.['data-display-type']==='Jobs')params.set('ResultsType','1')
 else need(!next?.['data-display-type'],'Unreviewed content pagination')
 const url=new URL(result['data-ajax-url'],ORIGIN);url.search=params.toString()
 need(url.origin===ORIGIN&&url.pathname==='/search-jobs/results'&&url.search.length<=Number(filters['data-ajax-char-limit'])
  &&params.get('Keywords')===''&&params.get('Location')===''&&params.get('SearchType')==='5'
  &&params.get('FacetFilters[0].ID')==='1269750'&&params.get('FacetFilters[0].FacetType')==='2'
  &&params.get('FacetFilters[0].FieldName')===''&&params.get('FacetFilters[0].Display')==='India','Native selected-country GET contract changed')
 return url.href
}
export function currentIndiaContract(html,client,core){
 const d=doc(html)
 for(const url of[SEARCH_CLIENT,SEARCH_CORE])need(d.nodes(n=>n.tag==='script'&&n.attrs.src&&new URL(n.attrs.src,ORIGIN).href===url).length===1,'Current search client/serializer declaration unavailable')
 const protocol=readCurrentTalentBrewProtocol(client,core),result=scope(d,'search-results'),filters=scope(d,'search-filters'),facet=india(d)
 need(result['data-current-page']==='1'&&result['data-records-per-page']==='10'&&result['data-facet-type']==='0'
  &&result['data-facet-term']===''&&result['data-organization-ids']===''&&facet['data-id']==='1269750','Unfiltered current native search scope changed')
 need(d.nodes(n=>n.tag==='input'&&classed(n,'filter-checkbox')&&Object.hasOwn(n.attrs,'checked')).length===0,'Unexpected preselected native filters')
 for(const name of['categories','locations','custom-facet','advanced-categories','advanced-locations','advanced-custom-facet'])need(filters['data-filtered-'+name]==='','Undeclared static native filter')
 const count=integer(facet['data-count']),globalTotal=integer(result['data-total-job-results'])
 const students=one(d.nodes(n=>n.tag==='input'&&n.attrs['data-facet-type']==='1'&&n.attrs['data-id']==='9022304'),'global student category').attrs
 return{protocol,count,globalTotal,studentCategoryCount:integer(students['data-count']),url:query(protocol,result,filters,facet),originalResultAttributes:result,originalIndiaFacet:facet}
}
export function bindCurrentPrograms(homeHTML,apacHTML,studentsHTML,contract){
 const home=doc(homeHTML),apac=doc(apacHTML),students=doc(studentsHTML)
 for(const url of[APAC,STUDENTS])need(home.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,ORIGIN).href===url).length>0,'Current public programme handoff changed')
 const applications=apac.nodes(n=>n.tag==='a'&&/learn more and apply/i.test(apac.text(n))).map(n=>new URL(n.attrs.href,ORIGIN).href)
 need(applications.length>0&&applications.every(url=>new RegExp('^'+ORIGIN+'/job/[^/]+/[^/]+/45831/\\d+$').test(url)),'Current APAC programmes use an unbound recruitment channel')
 const attrs=scope(students,'search-results')
 need(attrs['data-organization-ids']==='45831'&&attrs['data-facet-type']==='1'&&attrs['data-facet-term']==='9022304'
  &&integer(attrs['data-total-job-results'])===contract.studentCategoryCount
  &&students.nodes(n=>n.tag==='a'&&n.attrs.href==='/search-jobs').length>0,'Student category no longer belongs to the global native catalog')
 return{apac:APAC,studentCategory:STUDENTS,studentCategoryCount:contract.studentCategoryCount,apacNativeProgramURLs:applications,samePublicCatalog:true}
}
export function currentIndiaPage(body,url,contract,parseRows){
 const payload=parseEightfoldJson(body)
 need(payload&&typeof payload.results==='string'&&typeof payload.filters==='string'&&payload.hasContent===false,'Native filtered response envelope changed')
 const d=doc(payload.results),f=doc(payload.filters),a=scope(d,'search-results'),filters=scope(f,'search-filters'),facet=india(f),u=new URL(url)
 const total=integer(a['data-total-job-results']),page=integer(a['data-current-page']),pages=integer(a['data-total-pages'])
 need(total===contract.count&&integer(a['data-total-results'])===total&&a['data-records-per-page']==='10'
  &&page===Number(u.searchParams.get('CurrentPage'))&&pages===Math.max(1,Math.ceil(total/10))
  &&a['data-active-facet-id']==='1269750'&&integer(facet['data-count'])===total&&Object.hasOwn(facet,'checked')
  &&payload.hasJobs===(total>0),'Native country count, filter or pagination disagrees')
 const rows=total?parseRows(payload.results):[]
 need(rows.length===Math.min(10,Math.max(0,total-(page-1)*10)),'Native page row count disagrees')
 if(!total)need(d.nodes(n=>n.tag==='a'&&n.attrs['data-job-id']).length===0,'Unexpected rows in an empty native scope')
 const next=d.nodes(n=>n.tag==='a'&&classed(n,'next'))
 need(next.length===(page<pages?1:0),'Native next-page control disagrees')
 return{rows,total,page,pages,url,nextURL:page<pages?query(contract.protocol,a,filters,facet,page+1,next[0].attrs):null}
}
