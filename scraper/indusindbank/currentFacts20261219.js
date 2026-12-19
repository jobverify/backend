import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {need} from './currentRead20261219.js'
export const HOME='https://www.indusind.bank.in/',CAREERS='https://app1100.workline.hr/careers/',BOARD='https://app1100.workline.hr/Cportal/GeneralOpening.aspx',CLIENT='https://app1100.workline.hr/Cportal/GeneralOpenings.js?v=02092025',API='https://app1100.workline.hr/rec/TAServices.asmx/GetCurrentopening'
export const QUERY={method:'POST',body:JSON.stringify({JDFileName:'',OrgCode:'',KeyName:'',Type:'D',StateCode:''})}
export const hash=text=>createHash('sha256').update(text).digest('hex'),norm=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const one=(rows,label)=>{need(rows.length===1,'missing/ambiguous '+label);return rows[0]}
function currentListingDeclarations(native){
 const parents=new Map(),scripts=[]
 function walk(node,ancestors=[]){if(!node||typeof node!=='object'||node.inert)return;parents.set(node,ancestors);if(node.tag==='script')scripts.push(node);for(const child of node.children??[])walk(child,[...ancestors,node])}
 walk(one(native.nodes(n=>n.tag==='root'),'native document root'))
 const classic=n=>n.attrs.type==='text/javascript'&&!['async','defer','nomodule'].some(k=>Object.hasOwn(n.attrs,k))
 const context=n=>{const p=parents.get(n);return p.map(n=>n.tag).join('/')==='root/html/body/form'&&p[3].attrs.id==='form1'&&p[3].attrs.method==='post'&&p[3].attrs.action==='./GeneralOpening.aspx'}
 const client=one(scripts.filter(n=>n.attrs.src==='GeneralOpenings.js?v=02092025'&&classic(n)&&context(n)),'current declared client context')
 const expected=['','','','D','']
 const calls=scripts.filter(n=>{if(n.attrs.src||!classic(n)||!context(n))return false;let p;try{p=parse(n.raw??'',{ecmaVersion:'latest'})}catch{return false}const call=p.body[0]?.expression;return p.body.length===1&&p.body[0].type==='ExpressionStatement'&&call?.type==='CallExpression'&&!call.optional&&call.callee.type==='Identifier'&&call.callee.name==='GeneralOpeningsDataLoad'&&call.arguments.length===5&&call.arguments.every((v,i)=>v.type==='Literal'&&v.value===expected[i])})
 const call=one(calls,'actual direct unfiltered listing call context'),owner=parents.get(client).at(-1)
 need(owner===parents.get(call).at(-1),'listing client/call owners differ')
 const siblings=owner.children.filter(n=>typeof n==='object'&&n.tag==='script'&&!n.inert)
 need(siblings.indexOf(call)===siblings.indexOf(client)+1,'listing client/call source order differs')
}
export function authority(text,kind){
 const d=readVisibleNativeDocument(text,{strict:true}),title=norm(decodeNativeEntities(one(d.nodes(n=>n.tag==='title'),'publisher title').raw??''))
 if(kind==='home'){
  need(title==='IndusInd Bank - Cards, Loans, Accounts, Personal & NRI Banking Online','official homepage identity differs')
  need(d.nodes(n=>n.tag==='a'&&n.attrs.href===CAREERS&&norm(d.text(n))==='Careers').length>0,'visible official careers handoff unavailable')
 }else if(kind==='careers'){
  need(title==='IndusInd Bank Careers','native careers identity differs')
  need(d.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD&&norm(d.text(n)).includes('Apply Now')).length>0,'visible declared public board unavailable')
 }else{
  need(title==='IndusInd Bank - Workline - Possibilities Infinite','native board employer differs')
  const native=readNativeDocument(text)
  currentListingDeclarations(native)
  need(d.nodes(n=>n.tag==='div'&&(n.attrs.class??'').split(/\s+/).includes('loadopenings')).length===1,'active native listing owner missing')
 }
 return{kind,sha256:hash(text),programExecutionQualified:false,browserDependenciesQualified:false}
}
export function listingClient(text){need(hash(text)==='f27f13524ebd5a2a0b6d52c922e6ad40f7245251f6e38e6b928378e05572c8ff','whole declared read-only listing client programme changed');return{sha256:hash(text),readOnlyListingRequest:structuredClone(QUERY),publisherProgramExecuted:false}}
const known=['Req_No','Position_Name','PublishDate','JobSpecificationFile','MRFDetailFile','SearchKeyWord','City_Name','State_Name','ERF_Code','Company_Name','FunName','LOCATIONNAME','Experience','TimeDiff','Field1','Field2','TrackToken']
export function listing(text){let model,records,facets;try{model=JSON.parse(text);records=JSON.parse(model.d.obj1);facets=JSON.parse(model.d.obj2)}catch{need(false,'complete current listing JSON invalid')}
 need(model&&Object.keys(model).join(',')==='d'&&model.d?.__type==='CurrentOpeningDataNew'&&isDeepStrictEqual(Object.keys(model.d).sort(),['__type','obj1','obj2'])&&Array.isArray(records)&&records.length<=500&&Array.isArray(facets)&&facets.length<=32,'current native listing envelope differs');const seen=new Set()
 return{originalModel:model,originalFacets:facets,records:records.map((record,index)=>{need(record&&typeof record==='object'&&!Array.isArray(record),'native vacancy row is not an object');const heldReasons=['explicit-work-country-unavailable','full-native-criteria-unqualified'];if(Object.keys(record).some(k=>!known.includes(k)))heldReasons.push('unreviewed-native-fields');const id=norm(record.Req_No),title=norm(record.Position_Name);need(id&&title&&!seen.has(id),'native vacancy identity/title missing or duplicated');seen.add(id);const route=typeof record.TrackToken==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(record.TrackToken)&&typeof record.SearchKeyWord==='string'&&/^[\w-]{1,240}$/.test(record.SearchKeyWord)&&Number.isSafeInteger(record.ERF_Code)&&record.SearchKeyWord.endsWith('-'+record.ERF_Code)?'https://app1100.workline.hr/CandidatePortal/'+record.TrackToken+'/'+encodeURIComponent(record.SearchKeyWord):null;if(!route)heldReasons.push('native-public-detail-route-unavailable');return{index,id,title,detailURL:route,country:null,countryInferred:false,fullOriginalCriteriaQualified:false,heldReasons,originalRecord:structuredClone(record)}})}
}
export function detail(text,row){const d=readNativeDocument(text),visible=readVisibleNativeDocument(text,{strict:true}),r=row.originalRecord,title=norm(one(d.nodes(n=>n.tag==='title'),'own role title').raw??'');need(title===row.title,'own native detail title differs');need(visible.nodes(n=>n.tag==='label'&&norm(visible.text(n))===row.id).length===1,'own visible requisition differs');need(visible.nodes(n=>n.tag==='p'&&norm(visible.text(n))===norm(r.Field2||r.City_Name)).length>=1,'own visible placement differs');need(visible.nodes(n=>n.tag==='p'&&norm(visible.text(n))===norm(r.PublishDate)).length>=1,'own visible date differs');need(/Copyright\s+\d{4}\s+IndusInd Bank\./.test(visible.text(visible.nodes(n=>n.tag==='root')[0])),'own native role employer differs');const files=d.nodes(n=>n.tag==='input'&&n.attrs.id==='hideJobSpecificationFile'&&n.attrs.type==='hidden'),prf=one(d.nodes(n=>n.tag==='input'&&n.attrs.id==='PRFCode'&&n.attrs.type==='hidden'),'native PRF');need(/^[1-9]\d{0,15}$/.test(prf.attrs.value??''),'native PRF unavailable');const originalText=visible.text(visible.nodes(n=>n.tag==='root')[0]),errors=visible.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('error')).map(n=>visible.text(n));return{url:row.detailURL,originalText,originalHTMLSHA256:hash(text),nativePRFCode:prf.attrs.value,declaredFile:files.length===1?files[0].attrs.value:null,declaredFileAttributes:files.map(n=>structuredClone(n.attrs)),nativeVisibleServerErrors:errors.filter(Boolean),linkedCriteriaAcquired:false,fullOriginalCriteriaQualified:false,country:null,qualification:'Original role data preserved; city/state and job-board metadata are not work-country/full criteria proof'}
}
