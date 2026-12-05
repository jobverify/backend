import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const CURRENT_URL='https://www.goldisolar.com/career/'
const requireCurrent=(ok,reason)=>{if(!ok)throw Error('Goldi Solar current native intake: '+reason)}
const hasJobPosting=value=>value&&typeof value==='object'&&(
 (Array.isArray(value['@type'])?value['@type']:[value['@type']]).some(type=>typeof type==='string'&&/^(?:JobPosting|https?:\/\/schema\.org\/JobPosting\/?)$/.test(type))
 ||Object.values(value).some(child=>Array.isArray(child)?child.some(hasJobPosting):hasJobPosting(child))
)
export const describeDepartmentIntake=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),head=activeHead(html)
 requireCurrent(head.titles.length===1&&head.titles[0]==='Career - Goldi Solar'
  &&doc.nodes(n=>n.tag==='head').length===1,'active publisher title changed')
 requireCurrent(!doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']||'')).length,'active publisher navigation changed')
 const canonicals=doc.nodes(n=>n.sourceNamespace==='html'&&n.tag==='link'&&(n.attrs.rel||'').split(/\s+/).some(value=>value.toLowerCase()==='canonical'))
 requireCurrent(canonicals.length===1&&canonicals[0].attrs.href===CURRENT_URL,'active publisher canonical changed')
 for(const[property,content]of [['og:url',CURRENT_URL],['og:site_name','Goldi Solar']]){
  const nodes=doc.nodes(n=>n.tag==='meta'&&n.attrs.property===property)
  requireCurrent(nodes.length===1&&nodes[0].attrs.content===content,'active publisher metadata changed')
 }
 requireCurrent(!doc.nodes(n=>(n.attrs.itemtype||'').split(/\s+/).some(value=>/^https?:\/\/schema\.org\/JobPosting\/?$/.test(value))).length,'new native vacancy publication requires review')
 for(const script of doc.nodes(n=>n.tag==='script'&&(n.attrs.type||'').toLowerCase()==='application/ld+json')){
  let model
  try{model=JSON.parse(script.raw)}catch{requireCurrent(false,'native structured publication changed')}
  requireCurrent(!hasJobPosting(model),'new native vacancy publication requires review')
 }
 requireCurrent(doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Eligibility Criteria').length===1,'native eligibility heading changed')
 const tables=doc.nodes(n=>n.tag==='table'&&n.attrs.id==='tablepress-1')
 requireCurrent(tables.length===1,'native eligibility table changed')
 const table=tables[0],headers=doc.nodes(n=>n.tag==='th',table).map(n=>doc.text(n))
 requireCurrent(headers.length===2&&headers[0]==='Sr. No.'&&headers[1]==='Department','native eligibility columns changed')
 const rows=doc.nodes(n=>n.tag==='tr',table).map(n=>({node:n,cells:doc.nodes(td=>td.tag==='td',n)})).filter(row=>row.cells.length)
 requireCurrent(rows.length>0&&rows.length<=100,'native eligibility categories missing')
 const departmentEligibility=rows.map((row,index)=>{
  const cells=row.cells.map(n=>doc.text(n))
  requireCurrent(cells.length===2&&cells[0]===String(index+1)&&cells[1].length>0,'native eligibility row ownership changed')
  return{nativeRowNumber:cells[0],departmentEligibilityText:cells[1],sourceNativeHtml:html.slice(row.node.sourceStart,row.node.sourceEnd),
   country:null,city:null,jobId:null,fullRoleCriteria:null,establishesVacancy:false}
 })
 const forms=doc.nodes(n=>n.tag==='form')
 requireCurrent(forms.length===1&&forms[0].attrs.method?.toLowerCase()==='post'
  &&forms[0].attrs.action==='/career/#wpcf7-f3150-p57-o1','native generic application form changed')
 return{source:'goldisolar',recordKind:'department-eligibility-intake',observedRecordCount:departmentEligibility.length,observedVacancyCount:0,
  sourceScopeComplete:false,sourceListingComplete:false,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,
  currentNativePublicationVerified:true,externalFormProgrammeQualified:false,applicationURLRead:true,formActionURLRead:false,
  applicationInteractions:0,applicationSubmissions:0,
  sourceNativeRaw:[{sourceUrl:CURRENT_URL,sourceNativeHtml:html,country:null,city:null,jobId:null,legalHiringEmployer:null,fullRoleCriteria:null,
   departmentEligibility,nativeTableModel:table,declaredFormAction:forms[0].attrs.action,
   applicantFields:doc.nodes(n=>['input','select','textarea'].includes(n.tag),forms[0]).map(n=>({tag:n.tag,name:n.attrs.name??null,type:n.attrs.type??null})),
   departmentCategoriesEstablishVacancies:false,applicantCountryEstablishesJobCountry:false}]}
}
