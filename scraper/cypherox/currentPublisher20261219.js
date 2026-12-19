import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

// Cloudflare varies opaque contact-email carriers on every response. They do
// not select jobs. Project only their literal DOM attribute values; never
// decode addresses, execute the decoder, or request an email-protection URL.
export function projectCurrentCypheroxPublisher(html){
 const doc=readNativeDocument(html,{sourceRanges:true}),ranges=[]
 for(const node of doc.nodes(()=>true)){
  for(const name of ['data-cfemail','href']){
   const value=node.attrs[name]
   if(name==='href'&&!value?.startsWith('/cdn-cgi/l/email-protection#'))continue
   if(name==='data-cfemail'&&value===undefined)continue
   const encoded=name==='href'?value.slice('/cdn-cgi/l/email-protection#'.length):value
   if(!/^(?:[a-f\d]{2}){6,100}$/i.test(encoded)
    ||name==='data-cfemail'&&(node.tag!=='span'||node.attrs.class!=='__cf_email__')
    ||name==='href'&&node.tag!=='a')throw Error('Cypherox contact carrier changed')
   const start=node.sourceStart,end=node.sourceOpenEnd
   if(!Number.isInteger(start)||!Number.isInteger(end))throw Error('Cypherox contact source range unavailable')
   const opening=html.slice(start,end),token=name+'="'+value+'"',at=opening.indexOf(token)
   if(at<0||opening.indexOf(token,at+1)>=0)throw Error('Cypherox contact carrier is not an exact literal attribute')
   ranges.push({start:start+at+name.length+2,end:start+at+name.length+2+value.length})
  }
 }
 ranges.sort((a,b)=>a.start-b.start)
 if(ranges.some((r,i)=>i&&ranges[i-1].end>r.start))throw Error('Cypherox contact carrier ranges overlap')
 let projected=html
 for(const range of ranges.toReversed())projected=projected.slice(0,range.start)+'<OPAQUE-CONTACT-EMAIL>'+projected.slice(range.end)
 return {projected,carrierCount:ranges.length}
}
