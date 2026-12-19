import {createHash} from 'node:crypto'
import {readNativeDocument,activeIframeDeclarations,activeRecruitmentNavigationDeclarations} from '../../scraper-support/utils/activeNativeHtml.js'
import {hasClientDocumentBase} from '../../scraper-support/utils/reviewedClientProgram.js'
import {wholeHeldModel,check} from './currentModels20261117.js'
import {currentFlightData} from './currentFlight20261206.js'
import {requireReviewedActiveContext} from './currentActiveContext20261219.js'

// Homepage charging-station counts are live business data. They do not identify
// the employer or its recruitment inventory. Retain the complete original, but
// qualify the publisher using its identity, declarations and recruitment paths.
// The careers listing and every job detail still reconcile independently.
export function homepageAuthority(page){
 requireReviewedActiveContext(page,'current corporate profile changed: original active authority context unreviewed')
 check(!hasClientDocumentBase(page.text),'current corporate homepage authority base')
 const document=readNativeDocument(page.text),model=wholeHeldModel(page)
 // CSS-hidden frames can still load another native inventory. Inspect the
 // original context rather than the visible-node projection; true templates
 // remain inert. Recruitment labels must qualify even on ordinary URLs.
 const scope=(node,ancestors=[])=>{
  if(node.tag==='template'){
   check(!ancestors.some(tag=>['math','svg','foreignobject','annotation-xml'].includes(tag)),'current corporate authority unreviewed foreign template context')
   return
  }
  check(!['iframe','object','embed'].includes(node.tag),'current corporate authority unresolved original embedded carrier')
  if(node.tag==='a'&&node.attrs.href){
   const url=new URL(node.attrs.href,page.url)
   if(/careers?|\bjobs?\b|recruit|vacanc|\bhiring\b|open[-_ /]?(?:roles?|positions?)/i.test(document.text(node)+' '+url.href))
    check(url.href==='https://zeoncharging.com/careers','current corporate authority additional recruiting handoff')
  }
  for(const child of node.children)if(typeof child!=='string')scope(child,[...ancestors,node.tag])
 }
 scope(document.nodes(node=>node.tag==='root')[0])
 const flight=currentFlightData(page.text),recruitment=[]
 const walk=(value,depth=0)=>{
  check(depth<=128,'bounded current corporate authority data')
  if(typeof value==='string'){
   if(/careers?|\bjobs?\b|recruit|vacanc|\bhiring\b|\bapply\b|\bopenings?\b/i.test(value))recruitment.push(value)
  }else if(value&&typeof value==='object')for(const child of Object.values(value))walk(child,depth+1)
 }
 for(const record of flight.records.values())if(record.kind!=='import')walk(record.value)
 const authority={
  url:page.url,
  head:model.activeHead,
  canonicals:document.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical').map(n=>n.attrs),
  schemas:model.fullJSONModels.map(({attrs,value,parseError})=>({attrs,value,parseError})),
  forms:model.fullActiveForms,
  recruitment:model.activeRecruitmentDeclarations,
  frames:activeIframeDeclarations(page.text),
  navigation:activeRecruitmentNavigationDeclarations(page.text),
  eventHandlers:document.nodes(n=>Object.keys(n.attrs).some(key=>/^on[a-z]+$/i.test(key)))
   .map(n=>({tag:n.tag,attrs:n.attrs})),
  programmes:model.wholeExecutableDeclarations.filter(row=>!row.raw.startsWith('self.__next_f.push(')),
  imports:[...flight.records.values()].filter(row=>row.kind==='import').map(row=>JSON.stringify(row.value)).sort(),
  hints:[...flight.hints].sort(),
  flightRecruitment:[...new Set(recruitment)].sort(),
 }
 return createHash('sha256').update(JSON.stringify(authority)).digest('hex')
}

export const comparableCorporateDocuments=documents=>documents.map(page=>
 page.url==='https://zeoncharging.com/'&&page.authoritySHA256
  ?{url:page.url,authoritySHA256:page.authoritySHA256}:page)
