import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
export const CAREERS='https://aero360.co.in/careers/'
const check=(ok,message)=>{if(!ok)throw Error('Aero360 current native: '+message)}
const closed=n=>Number.isSafeInteger(n?.sourceStart)&&Number.isSafeInteger(n?.sourceOpenEnd)&&Number.isSafeInteger(n?.sourceCloseStart)&&Number.isSafeInteger(n?.sourceEnd)
function publisher(html,current){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=doc.nodes(n=>n.tag==='root')[0],heads=doc.nodes(n=>n.tag==='head'),head=activeHead(html),text=doc.text(root)
 check(heads.length===1&&head.titles.length===1&&head.titles[0]==='Careers - Aero360'&&doc.nodes(n=>n.tag==='title',heads[0]).length===1,'active publisher title changed')
 check(!doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']||'')).length,'publisher navigation changed')
 check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='Careers').length===1&&/Aero\s*360/i.test(text)&&/Dronix Technologies Private Limited/i.test(text),'active careers publisher changed')
 if(current){const canonical=doc.nodes(n=>n.tag==='link'&&(n.attrs.rel||'').split(/\s+/).includes('canonical'));check(canonical.length===1&&canonical[0].attrs.href===CAREERS&&doc.nodes(n=>n===canonical[0],heads[0]).length===1,'publisher canonical changed')
  for(const [property,value]of [['og:url',CAREERS],['og:title','Careers - Aero360'],['og:site_name','Aero 360']]){const nodes=doc.nodes(n=>n.tag==='meta'&&n.attrs.property===property);check(nodes.length===1&&nodes[0].attrs.content===value&&doc.nodes(n=>n===nodes[0],heads[0]).length===1,'publisher metadata changed')}
 }
 return{doc,root}
}
export function hasAeroPublisher(html){try{publisher(String(html??''),false);return true}catch{return false}}
function observation(title,text,raw,panelHTML,widget,index,locations=[],applications=[]){
 return{title,company:'Aero360 - Dronix Technologies',department:null,location:null,city:null,country:null,jobId:null,requisitionId:null,sourceUrl:CAREERS,applyUrl:null,link:null,employmentType:null,experienceRequired:null,minimumQualification:null,preferredQualification:null,requiredSkills:[],postingDate:null,closingDate:null,jobDescription:text||null,sourceNativeRoleHtml:raw,sourceNativeJobDescriptionHtml:panelHTML,sourceNativeWidgetId:widget||null,sourceNativeObservationIndex:index,sourceNativeLocationStatements:locations,sourceNativeRoleApplicationDeclarations:applications,sourceDetailComplete:false,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,legalHiringEmployer:null,sourceUnresolved:['native-role-country-and-location-unqualified','legal-hiring-employer-unresolved','stable-vacancy-identity-unresolved','per-role-application-scope-unresolved',...(!text?['native-criteria-unavailable']:[])]}
}
export function inspectAeroRoles(input,{current=false}={}){
 const html=String(input??''),{doc,root}=publisher(html,current),parents=new Map(),walk=n=>{for(const c of n.children||[])if(typeof c!=='string'){parents.set(c,n);walk(c)}};walk(root)
 const ancestor=(node,predicate)=>{for(let at=parents.get(node);at;at=parents.get(at))if(predicate(at))return at;return null},headings=doc.nodes(n=>n.tag==='h4'),native=headings.filter(n=>n.attrs.role==='tab'),scopedApply=new Set(),roles=[]
 const declarations=nodes=>nodes.filter(n=>n.tag==='a'&&/apply\s+now/i.test(doc.text(n))&&typeof n.attrs.href==='string').map(n=>({label:doc.text(n),href:n.attrs.href,sourceNativeHtml:closed(n)?html.slice(n.sourceStart,n.sourceEnd):null}))
 if(native.length){
  const opens=doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Current Openings'),ends=doc.nodes(n=>n.tag==='h2'&&doc.text(n)==='Subscribe To Our Newsletter')
  if(current)check(opens.length===1&&ends.length===1,'native role section boundaries changed')
  const selected=native.filter(n=>!current||n.sourceStart>opens[0].sourceEnd&&n.sourceEnd<ends[0].sourceStart)
  if(current)check(headings.filter(n=>n.sourceStart>opens[0].sourceEnd&&n.sourceEnd<ends[0].sourceStart).length===selected.length,'unbound native role heading changed')
  for(const heading of selected){
   const title=doc.text(heading),id=heading.attrs.id,target=heading.attrs['aria-controls'],item=ancestor(heading,n=>doc.hasClass(n,'elementor-accordion-item'))
   check(title&&/^elementor-tab-title-\d+$/.test(id||'')&&/^elementor-tab-content-\d+$/.test(target||'')&&doc.hasClass(heading,'elementor-tab-title'),'native role title binding changed')
   check(closed(heading)&&closed(item)&&doc.nodes(n=>n.attrs.id===id).length===1&&doc.nodes(n=>n.tag==='h4',item).length===1,'duplicate or unclosed native role identity')
   const contents=doc.nodes(n=>n.attrs.id===target);check(contents.length===1,'native role panel identity unavailable or ambiguous')
   const panel=contents[0];check(closed(panel)&&panel.attrs.role==='tabpanel'&&panel.attrs['aria-labelledby']===id&&doc.hasClass(panel,'elementor-tab-content')&&doc.nodes(n=>n===panel,item).length===1,'native role title and criteria panel do not reconcile')
   const text=doc.text(panel),inner=html.slice(panel.sourceOpenEnd,panel.sourceCloseStart),apps=doc.nodes(n=>n.tag==='a',panel);apps.forEach(n=>scopedApply.add(n))
   const locations=[...new Set(doc.nodes(n=>['p','li'].includes(n.tag),panel).map(n=>doc.text(n)).filter(t=>/^(?:Job\s+)?(?:Location|Country)\s*:/i.test(t)))]
   roles.push(observation(title,text,html.slice(item.sourceStart,item.sourceEnd),inner,id,roles.length,locations,declarations(apps)))
  }
 }else{
  check(!current,'current native role controls unavailable')
  const main=doc.nodes(n=>n.tag==='main')[0]||root,boundaries=doc.nodes(n=>/^h[1-4]$/.test(n.tag),main)
  for(const heading of doc.nodes(n=>n.tag==='h4',main)){const title=doc.text(heading);check(title&&closed(heading),'legacy native role heading unavailable');const end=boundaries.find(n=>n.sourceStart>heading.sourceEnd)?.sourceStart??main.sourceCloseStart??html.length,inner=html.slice(heading.sourceEnd,end),part=readNativeDocument(inner),text=part.text(part.nodes(n=>n.tag==='root')[0]);roles.push(observation(title,text,html.slice(heading.sourceStart,end),inner,null,roles.length))}
 }
 check(roles.length>0&&roles.length<=100,'native role observations unavailable or beyond finite bound')
 return{roles,unscopedApplicationDeclarations:declarations(doc.nodes(n=>n.tag==='a'&&!scopedApply.has(n)))}
}
