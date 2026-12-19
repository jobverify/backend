import {isDeepStrictEqual} from 'node:util'
import {decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {need} from './currentFacts20261120.js'

// Visibility and input suppression do not disable scripts or load/error events.
// Only actual ordinary HTML template contents are omitted from this traversal.
// Foreign content stays in the conservative browser context; integration points
// return to HTML before deciding whether a nested template is actually inert.
export function browserContextNodes(root){
 const result=[];let count=0
 function visit(node,namespace='html',depth=0){
  need(++count<=50000&&depth<=512,'finite whole-document browser context exceeded')
  const own=node.tag==='svg'?'svg':node.tag==='math'?'math':namespace
  // The shared reader treats raw-element names as HTML in every namespace.
  // Foreign raw markup therefore has no parsed descendants to inspect. Hold
  // that unknown context; escaped text and actual HTML raw/RCDATA stay text.
  need(own==='html'||typeof node.raw!=='string'||!node.raw.includes('<'),'unparsed foreign raw-element markup needs context review')
  result.push(node)
  if(own==='html'&&node.tag==='template'){
   need(!Object.keys(node.attrs).some(k=>/^shadowroot/.test(k)),'unqualified declarative shadow activation')
   return
  }
  let childrenNamespace=own
  if(own==='svg'&&['foreignobject','desc','title'].includes(node.tag))childrenNamespace='html'
  if(own==='math'&&node.tag==='annotation-xml'&&/^(?:text\/html|application\/xhtml\+xml)$/i.test(node.attrs.encoding??''))childrenNamespace='html'
  for(const child of node.children??[]){if(typeof child==='string')continue;const mathText=own==='math'&&['mi','mo','mn','ms','mtext'].includes(node.tag)&&!['mglyph','malignmark'].includes(child.tag);visit(child,mathText?'html':childrenNamespace,depth+1)}
 }
 visit(root);return result
}

const videoFrame={
 'video-iframe':'',src:'',frameborder:'0',allow:'autoplay; fullscreen; picture-in-picture',
 style:'position: absolute; top: 0; left: 0; width: 100%; height: 100%;',
}
export function qualifyOwnExecutionHeaders(headers){
 const policy=headers['content-security-policy']
 // The actual current top-level pages restrict only framing. Additional script,
 // sandbox or inherited policies need a new review of the original response.
 need(policy==null||policy.trim()==="frame-ancestors 'self'",'unreviewed own HTTP execution policy')
 need(headers['content-security-policy-report-only']==null,'unreviewed own HTTP policy declaration')
}
export function qualifyOwnExecutionContext(root,url){
 const nodes=browserContextNodes(root),frames=[]
 for(const node of nodes){
  need(!Object.keys(node.attrs).some(k=>/^on[a-z]/i.test(k)),'unreviewed whole-document event carrier')
  if(node.tag==='meta')need(!/^content-security-policy(?:-report-only)?$/i.test((node.attrs['http-equiv']??'').trim()),'unreviewed document execution policy')
  for(const [name,value]of Object.entries(node.attrs))if(['href','src','xlink:href','action','formaction'].includes(name)){
   const scheme=decodeNativeEntities(String(value)).replace(/[\u0000-\u0020]/g,'')
   need(!/^javascript:/i.test(scheme),'unreviewed JavaScript navigation carrier')
  }
  if(['iframe','object','embed'].includes(node.tag))frames.push(node)
 }
 if(frames.length){
  need(url==='https://www.checkout.com/careers'&&frames.length===1,'unreviewed whole-document embedded context')
  need(frames[0].tag==='iframe'&&frames[0].raw===''&&isDeepStrictEqual(frames[0].attrs,videoFrame),'current empty corporate video carrier differs')
 }
 return nodes
}
