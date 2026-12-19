import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'

const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const regionNames=new Intl.DisplayNames(['en'],{type:'region'})
const countryNames=new Set()
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
 const code=String.fromCharCode(a,b),name=regionNames.of(code)
 if(name&&name!==code&&!['ZZ','EU','UN','XA','XB','QO','EZ'].includes(code))countryNames.add(name.toLowerCase())
}

// The publisher hydrates one JobListBlock with all rows, although only the
// first 30 are initially displayed. Parse that JSON as data, never execute it.
export function readCompleteCurrentInventory(html){
 try{
  const doc=document(html)
  const scripts=doc.nodes(node=>node.tag==='script'&&node.raw?.includes('ReactDOMClient.hydrateRoot'))
  if(scripts.length!==1)return null
  const match=scripts[0].raw.match(/^\s*ReactDOMClient\.hydrateRoot\((react_[a-f\d]+),\s*React\.createElement\(LayoutWrapper,(\{[\s\S]*\})\)\);?\s*$/)
  if(!match)return null
  const mounts=doc.nodes(node=>node.attrs.id===match[1])
  if(mounts.length!==1)return null
  const model=JSON.parse(match[2]),child=model.siteLayoutProps?.child
  if(child?.pageName!=='GenericPage'||!Array.isArray(child.components?.items))return null
  const blocks=child.components.items.filter(block=>block.blockName==='JobListBlock')
  if(blocks.length!==1)return null
  const block=blocks[0]
  if(!Array.isArray(block.jobs)||!block.jobs.length||!Array.isArray(block.filters)
   ||block.filters.length!==3||clean(block.defaultSearchTerm)||block.loadMoreJobsText!=='Load more')return null
  for(const [property,label] of [['country','All countries'],['location','All locations'],['positionType','All position types']]){
   const filters=block.filters.filter(filter=>filter.property===property)
   if(filters.length!==1||clean(filters[0].defaultValue)||filters[0].allOption!==label)return null
  }
  const visible=doc.text(mounts[0]),totals=[...visible.matchAll(/\b(\d+)\s+Vacancies\b/g)]
  const pageCounts=[...visible.matchAll(/Load more\s*\(\s*(\d+)\s+of\s+(\d+)\s*\)/g)]
  if(totals.length!==1||pageCounts.length!==1)return null
  const total=Number(totals[0][1]),shown=Number(pageCounts[0][1])
  if(total!==block.jobs.length||Number(pageCounts[0][2])!==total||shown<1||shown>total)return null
  const ids=new Set(),countryCounts={},rows=[]
  for(const job of block.jobs){
   const title=clean(job.title?.linkText),location=clean(job.location),country=clean(job.country)
   const url=new URL(job.title?.href,'https://www.akersolutions.com/careers/job-search/')
   const id=url.searchParams.get('jobPostId')
   if(!title||!location||!countryNames.has(country.toLowerCase())
    ||url.origin!=='https://www.akersolutions.com'||url.username||url.password||url.hash
    ||!/^\/careers\/job-search\/?$/.test(url.pathname)||[...url.searchParams].length!==1
    ||!/^\d+$/.test(id??'')||ids.has(id))return null
   ids.add(id);countryCounts[country]=(countryCounts[country]??0)+1
   rows.push({id,url:url.href,title,location,country,region:clean(job.region),
    positionType:clean(job.positionType),deadline:clean(job.deadline)})
  }
  const links=doc.nodes(node=>node.tag==='a'&&/jobPostId=/.test(node.attrs.href??''),mounts[0])
  if(links.length!==shown)return null
  for(let index=0;index<shown;index++){
   const text=doc.text(links[index]),row=rows[index]
   if(new URL(links[index].attrs.href,'https://www.akersolutions.com').href!==row.url
    ||![row.title,row.location,row.country].every(value=>text.includes(value)))return null
  }
  return {globalJobCount:total,countryCounts,indiaCount:rows.filter(row=>row.country.toLowerCase()==='india').length,
   jobIds:rows.map(row=>row.id),fingerprint:JSON.stringify(rows)}
 }catch{return null}
}
