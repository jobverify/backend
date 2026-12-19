import {check} from './currentModels20261117.js'

const title="Karbonn REBEL & REBEL PRO | Don't Follow. Just Rebel."
const heading="Karbonn Rebel — Don't follow. Just Rebel."
// This is a product-publisher binding, never proof of a hiring employer.
export function readPublishedKarbonnProduct(doc,head,profile){
 check(head.titles.length===1&&head.titles[0]===title,'reviewed published product title')
 const meta=property=>{
  const rows=head.metas.filter(row=>row.property===property)
  check(rows.length===1&&typeof rows[0].content==='string','unique current product metadata '+property)
  return rows[0].content
 }
 check(meta('og:title')===title&&meta('og:site_name')==='Karbonn'
  &&meta('og:url')===profile.landing.replace(/\/$/,''),'consistent current product publisher metadata')
 const headings=doc.nodes(node=>node.tag==='h1')
 check(headings.length===1&&doc.text(headings[0])===heading,'authored current product heading')
 const brandHomes=doc.nodes(node=>node.tag==='a'&&node.attrs['aria-label']==='Karbonn — home')
 const logos=doc.nodes(node=>node.tag==='img'&&node.attrs.alt==='Karbonn'&&node.attrs.src==='/images/karbonn-logo.svg')
 check(brandHomes.length===2&&brandHomes.every(node=>node.attrs.href==='/')&&logos.length===2,'active current brand navigation and logos')
 check(doc.nodes(node=>node.tag==='a'&&node.attrs.href==='/rebel-pro'&&doc.text(node)==='Karbonn Rebel Pro').length===1,
  'authored current second-product navigation')
 const support=['mailto:support@jainaindia.com','mailto:karbonncare@utlinks.com']
 for(const href of support)check(doc.nodes(node=>node.tag==='a'&&node.attrs.href===href&&doc.text(node)===href.slice(7)).length===1,
  'current product support declaration')
 const handoffs=doc.nodes(node=>node.tag==='a'&&/^https:\/\/www\.amazon\.in\//.test(node.attrs.href||''))
 check(handoffs.length===3&&handoffs.every(node=>node.attrs.href===profile.productJoinHandoff)
  &&handoffs.some(node=>doc.text(node)==='Buy Now on Amazon.in'),'current visible retail handoffs')
 return {productLandingProfile:'published-rebel-and-rebel-pro',
  productMarketingHandoffs:handoffs.map(node=>({attrs:node.attrs,text:doc.text(node)})),
  productPublisherIdentityQualified:true,nativeEmployerLegalContinuityQualified:false}
}
