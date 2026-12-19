import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'

// Finite original public company173721/job5206335 cohort, captured2026-12-19.
// These are count/identity declarations, never a substitute for the independent
// complete connection, public detail, country and closing checks.
const reviewed={
 counts:{__typename:'Counts',roles:[{__typename:'ListCount',optionId:'751461',name:'Product',count:1}],
  locations:[{__typename:'ListCount',optionId:'406413',name:'Bangalore Urban',count:1}],
  acceptedRemoteLocations:[{__typename:'ListCount',optionId:'1647',name:'India',count:1}],
  jobTypes:[{__typename:'ListCount',optionId:'full-time',name:'full-time',count:1}],
  jobSources:[{__typename:'ListCount',optionId:'wellfound',name:'Wellfound',count:1}]},
 job:{id:'5206335',title:'Founder’s Office - Product',primaryRoleTitle:'Product',primaryRoleParent:'Product',locationNames:['Bangalore Urban'],acceptedRemoteLocationNames:['India'],jobType:'full_time',remote:true,startup:{__ref:'Startup:173721'}},
}
const plain=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value))
export function hasReviewedCurrentPositiveFacets(counts,job){
 return Boolean(job)&&isDeepStrictEqual(plain(counts),reviewed.counts)
  &&isDeepStrictEqual(Object.fromEntries(Object.keys(reviewed.job).map(key=>[key,plain(job[key])])),reviewed.job)
}
export function isReviewedUnactivatedSignInFrame(node,path){
 return node.tag==='iframe'&&node.inert===true&&node.sourceNamespace==='html'&&(node.raw??'')===''
  &&isDeepStrictEqual(path.map(p=>p.tag),['root','html','body','div','div','header'])
  &&path.every(p=>p.tag==='root'||p.sourceNamespace==='html')
  &&[{class:'styles_alGoogleOneTapIframe__iyQc5',id:'al-google-one-tap-iframe',src:'/auth/google_one_tap'},
   {class:'styles_alGoogleOneTapIframe__iyQc5',id:'al-google-one-tap-iframe',src:'/auth/google_one_tap',title:'Sign in with Google'}].some(attrs=>isDeepStrictEqual(node.attrs,attrs))
}
export function readSwymVisiblePublication(html){
 const raw=readNativeDocument(html,{sourceRanges:true}),ranges=[]
 const visit=(node,foreign=false)=>{
  const foreignContext=foreign||['math','svg'].includes(node.tag)
  if(node.tag==='template'&&node.sourceNamespace==='html'&&!foreignContext){ranges.push([node.sourceStart,node.sourceEnd??html.length]);return}
  for(const child of node.children??[])if(typeof child==='object')visit(child,foreignContext)
 }
 visit(raw.nodes(n=>n.tag==='root')[0]);let projected=html
 for(const[start,end]of ranges.reverse())projected=projected.slice(0,start)+' '.repeat(end-start)+projected.slice(end)
 return readVisibleNativeDocument(projected,{strict:true})
}
