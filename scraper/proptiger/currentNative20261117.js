import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const HOME='https://www.proptiger.com/careers',ORIGIN='https://www.proptiger.com'
const profiles = ['./reviewedCurrent20261117.json', './reviewedCurrent20261229.json'].map(file => JSON.parse(readFileSync(new URL(file, import.meta.url))))
const holds=['native-configured-empty-openings-model-and-general-intake-are-not-company-wide-zero-proof','departments-and-locations-are-native-form-filter-preferences-not-vacancies-or-countries','whole-company-country-full-role-criteria-and-application-scopes-unqualified']
const one=(rows,label)=>{need(rows.length===1,'expected unique '+label);return rows[0]}
const stringList=(value,label)=>{need(Array.isArray(value)&&value.length<=100&&value.every(s=>typeof s==='string'&&s.length>0&&s.length<=200)&&new Set(value).size===value.length,'native '+label+' list changed');return value}
// Hidden native form controls are retained as original form data only. They
// cannot supply visible vacancy text, criteria, employer or role country.
const rawNodes=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.filter(child=>typeof child!=='string').flatMap(child=>rawNodes(child,predicate))]
export function parseCurrentPropTiger(html){
 const doc=readNativeDocument(html),scripts=doc.nodes(n=>n.tag==='script'&&!n.attrs.src),rows=new Map(),imports=new Map();let stream=''
 need(!doc.nodes(n=>n.tag==='base').length,'unreviewed native base URL')
 for(const script of scripts){if(!script.raw?.includes('__next_f'))continue;if(script.raw==='(self.__next_f=self.__next_f||[]).push([0])')continue;const m=script.raw.match(/^self\.__next_f\.push\((\[.*\])\)$/s);need(m,'unsupported literal native Flight carrier');const frame=JSON.parse(m[1]);need(Array.isArray(frame)&&frame.length===2&&frame[0]===1&&typeof frame[1]==='string','native Flight frame changed');stream+=frame[1];need(stream.length<=2*1024*1024,'native Flight byte bound')}
 const ids=new Set();for(const line of stream.split('\n')){const m=line.match(/^([a-f0-9]+):(.*)$/s);if(!m)continue;need(!ids.has(m[1])&&ids.size<4096,'duplicate/excessive native Flight identity');ids.add(m[1]);if(m[2].startsWith('I'))imports.set(m[1],JSON.parse(m[2].slice(1)));else if(m[2].startsWith('[')||m[2].startsWith('{'))rows.set(m[1],JSON.parse(m[2]))}
 const candidates=[],forms=[],walk=(value,id,depth=0)=>{need(depth<=64,'native Flight tree bound');if(!value||typeof value!=='object')return;if(Array.isArray(value)&&value[0]==='$'&&value.length===4&&value[3]&&typeof value[3]==='object'){if(Object.hasOwn(value[3],'openings'))candidates.push({recordID:id,component:value[1],props:value[3]});if(value[3].mode==='general')forms.push({recordID:id,component:value[1],props:value[3]})}for(const child of Object.values(value))walk(child,id,depth+1)}
 for(const [id,value]of rows)walk(value,id)
 const roles=one(candidates,'native OpenRolesClient props'),form=one(forms,'native general CareerForm props'),binding=imports.get(String(roles.component).replace(/^\$L/,'')),formBinding=imports.get(String(form.component).replace(/^\$L/,''))
 need(Array.isArray(binding)&&binding[0]===63495&&binding[2]==='OpenRolesClient'&&Array.isArray(formBinding)&&formBinding[0]===10970&&formBinding[2]==='CareerForm','current native component/programme identity changed')
 need(isDeepStrictEqual(Object.keys(roles.props).sort(),['departments','locations','openings'])&&Array.isArray(roles.props.openings)&&roles.props.openings.length===0,'native openings are nonempty or changed and require current full-role verification')
 stringList(roles.props.departments,'department');stringList(roles.props.locations,'location preference')
 const main=rows.get(roles.recordID),childIndex=main?.[3]?.children?.findIndex(n=>Array.isArray(n)&&n[1]===roles.component&&n[3]===roles.props)
 need(main?.[0]==='$'&&main[1]==='main'&&main[3]?.id==='career-page'&&childIndex>=0&&form.props.departments===`$${roles.recordID}:props:children:${childIndex}:props:departments`,'native general-intake department reference changed')
 const nativeForm=one(doc.nodes(n=>n.tag==='form'),'current general-intake form');need(nativeForm.attrs.action==='/api/careers?type=right-opportunity'&&nativeForm.attrs.method==='post'&&nativeForm.attrs.enctype==='multipart/form-data','native general-intake action/method changed')
 const select=one(rawNodes(nativeForm,n=>n.tag==='select'&&n.attrs.name==='interestedDepartment'),'native department preference control'),options=rawNodes(select,n=>n.tag==='option'&&n.attrs.value).map(n=>n.attrs.value);need(isDeepStrictEqual(options,roles.props.departments),'native form/native department preferences differ')
 const rolesSection=one(doc.nodes(n=>n.attrs.id==='roles'),'native roles section'),jobsNode=one(rawNodes(rolesSection,n=>doc.hasClass(n,'jobs')),'empty native jobs container');need(jobsNode.children.length===0&&Object.hasOwn(jobsNode.attrs,'hidden')&&doc.nodes(n=>n.tag==='h3'&&doc.text(n)==='There are currently no jobs available').length===1,'current rendered empty openings model changed')
 return {nativeOpenRoles:{...roles,binding},nativeGeneralForm:{...form,binding:formBinding},fullFlightStream:stream,originalForm:structuredClone(nativeForm),records:[{nativeId:'career-form',recordKind:'general-intake',sourceUrl:HOME+'#career-form',country:null,city:null,location:null,sourceDescription:doc.text(nativeForm),sourceDetailComplete:false,sourceEmployerQualified:false,sourceApplicationQualified:false,originalModel:structuredClone(nativeForm)}]}
}
export async function runCurrentPropTiger(options={}){
 const assets = profiles.flatMap(profile => profile.documents.map(programme => [programme.url, 'js']))
 const maxReads = 2 * (1 + Math.max(...profiles.map(profile => profile.documents.length)))
 const io=createCurrentReader(options,[[HOME,'html'],...assets],{maxReads})
 try{
  const acquire = async expectedProfile => {
   const page = await io.read(HOME), doc = readNativeDocument(page.text)
   need(isDeepStrictEqual(activeHead(page.text).titles,['Careers - Proptiger.com'])
    && doc.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical' && n.attrs.href === HOME).length === 1
    && doc.nodes(n => n.tag === 'h1' && doc.text(n) === 'Build your Career at PropTiger').length === 1
    && doc.nodes(n => n.tag === 'body').map(doc.text).join(' ').includes('PropTiger Marketing Services Private Limited.'), 'current careers/legal publisher identity changed')
   const declared = doc.nodes(n => n.tag === 'script' && n.attrs.src).map(n => new URL(n.attrs.src,ORIGIN).href)
   const matches = profile => isDeepStrictEqual(declared, profile.documents.map(programme => programme.url))
   const profile = expectedProfile ?? profiles.find(matches)
   need(profile && matches(profile), 'complete current declared programme cohort changed')
   const model = parseCurrentPropTiger(page.text), programmes = []
   for (const programme of profile.documents) {
    const original = await io.read(programme.url)
    need(original.sha256 === programme.sha256, 'complete reviewed native programme changed')
    programmes.push({ url: programme.url, body: original.text })
   }
   return {page:{url:HOME,body:page.text},profile,model,programmes}
  }
  const opening=await acquire(),closing=await acquire(opening.profile);need(isDeepStrictEqual(opening,closing),'whole raw native careers/programme/model/form closing changed');io.check()
  const counts={source:'proptiger',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null},jobs=attachInventoryEvidence([],{status:'discovery-only',surface:HOME,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:holds.join('; ')})
  attachSourceObservationEvidence(jobs,counts);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...counts,lifecycleCleanupAllowed:false,fullNativeClosingEqual:true,reviewedProgrammeProfileOn:opening.profile.reviewedOn,nativeOpenRoles:opening.model.nativeOpenRoles,records:opening.model.records,originalModels:{opening,closing},holds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }finally{io.close()}
}
