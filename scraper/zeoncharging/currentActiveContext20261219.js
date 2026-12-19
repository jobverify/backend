import fs from 'node:fs'
import {isDeepStrictEqual as equal} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {check} from './currentModels20261117.js'

// This complements the existing publisher/Flight/vacancy models. Walk original
// elements, including hidden ones: visibility is not an execution boundary.
// Ordinary HTML template children are inert; declarative shadow DOM is a new
// rendering/execution context and has no reviewed source contract here.
export function originalActiveContext(html){
 const doc=readNativeDocument(html),declarations=[],flight=new Set()
 const visit=(node,ancestors=[])=>{
  const path=[...ancestors,node.tag],attrs=node.attrs
  if(node.tag==='template'){
   check(!ancestors.some(tag=>['math','svg','foreignobject','annotation-xml'].includes(tag)),'current authority foreign template context')
   check(!Object.keys(attrs).some(key=>/^shadowroot/i.test(key)),'current authority declarative shadow context unreviewed')
  }
  const handlers=Object.fromEntries(Object.entries(attrs).filter(([key])=>/^on/i.test(key)))
  if(Object.keys(handlers).length)declarations.push({kind:'handlers',path,attrs:handlers})
  // Bind the whole element/attribute context, rather than a list of dangerous
  // tags. Classes, inert/hidden attributes, foreign animation and resource or
  // policy attributes can alter rendering even without a new script/handler.
  // Literal Flight frames are separately normalized by original carrier path;
  // their complete data/grammar remains bound by currentFlightData.
  const flightFrame=node.tag==='script'&&(node.raw??'').startsWith('self.__next_f.push(')
  if((node.tag!=='template'||Object.keys(attrs).length)&&!flightFrame)
   declarations.push({kind:'element',path,attrs})
  if(Object.hasOwn(attrs,'style'))declarations.push({kind:'inline-style',path,raw:attrs.style})
  const executableURLs=Object.fromEntries(Object.entries(attrs).filter(([,value])=>/^\s*(?:(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/html|image\/svg\+xml))/i.test(value)))
  if(Object.keys(executableURLs).length)declarations.push({kind:'executable-url',path,attrs:executableURLs})
  if(node.tag==='script'){
   const raw=node.raw??''
   if(raw.startsWith('self.__next_f.push('))flight.add(JSON.stringify({path,attrs}))
   // The full original structured data is independently retained/reconciled.
   // Role data must remain independently holdable without losing its siblings.
   else declarations.push({kind:'script',path,attrs,raw:attrs.type==='application/ld+json'?null:raw})
  }
  if(['style','noscript','noembed','noframes','xmp','plaintext','textarea'].includes(node.tag))
   declarations.push({kind:'raw-context',path,attrs,raw:node.raw??''})
  if(node.tag==='template')return
  for(const child of node.children)if(typeof child!=='string')visit(child,path)
 }
 visit(doc.nodes(node=>node.tag==='root')[0])
 return{declarations,flightContexts:[...flight].sort()}
}

let cohort
export function requireReviewedActiveContext(page,label='current native authority original active context changed or unreviewed'){
 cohort??=JSON.parse(fs.readFileSync(new URL('./currentActiveContext20261219.json',import.meta.url),'utf8'))
 const original=originalActiveContext(page.text),known=cohort.surfaces[page.url]
 check(Array.isArray(known)&&known.some(row=>equal(row.context,original)),label)
}
