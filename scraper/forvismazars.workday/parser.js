import {isDeepStrictEqual} from 'node:util'
import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,nativeDate,nativeCountryName,plainNativeHTML,oneNative,hasClass} from '../../scraper-support/shared/nativeJobPosting.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
export const SOURCE='forvismazars',COMPANY='Forvis Mazars',CORPORATE='https://careers.forvismazars.com/',ORIGIN='https://careers-asia.forvismazars.com',INDIA=ORIGIN+'/countries/india/',CANONICAL_INDIA=ORIGIN+'/india/'
export const TERMS=ORIGIN+'/wp-json/wp/v2/location?per_page=100&page=1&_envelope=1',listingURL=page=>ORIGIN+'/wp-json/wp/v2/job-offer?per_page=100&page='+page+'&_envelope=1'
const ensure=(v,m)=>requireNative(v,'Forvis Mazars: '+m),text=v=>typeof v==='string',positive=v=>Number.isSafeInteger(v)&&v>0
const single=(doc,predicate,label)=>oneNative(doc.nodes(predicate),'Forvis Mazars '+label)
const contentKey=h=>plainNativeHTML(h).replace(/\s+/g,'')
const country=label=>{const tail=label.split(',').at(-1).trim();return nativeCountryName(tail==='Hong Kong'?'HK':tail==='Republic of Korea'?'KR':tail)}

function locationCountry(term, terms) {
  const visited = new Set()
  let resolved = null
  for (let location = term; location; location = terms.get(location.parent)) {
    if (visited.has(location.id)) return null
    visited.add(location.id)
    const named = country(location.name)
    if (resolved && named && resolved !== named) return null
    resolved ??= named
    if (location.parent === 0) return resolved
  }
  return null
}

const indiaCities = new Map([
  ['pune', 'Pune'], ['mumbai', 'Mumbai'], ['jaipur', 'Jaipur'], ['gurgaon', 'Gurugram'],
  ['gurugram', 'Gurugram'], ['delhi', 'Delhi'], ['new delhi', 'New Delhi'], ['bengaluru', 'Bengaluru'],
])
const officeAssignment = /^We are seeking [\p{L} -]+ to join our [\p{L} &-]+ (?:team|department) in our ([\p{L} -]+) office\.?$/iu
const locationField = /^Location\s*[:–-]\s*/i

function foreignTitleCountry(title, terms) {
  const where = /\(based in (?:the )?([^)]+)\)$/i.exec(title)?.[1]?.trim()
  if (!where) return null
  const explicitCountry = nativeCountryName(where)
  const countries = new Set()
  for (const term of terms.values()) {
    const location = term.name.includes(',') ? term.name.split(',').slice(0, -1).join(',').trim() : term.name
    const advertised = locationCountry(term, terms)
    if (advertised && (advertised === explicitCountry || location.toLowerCase() === where.toLowerCase())) {
      countries.add(advertised)
    }
  }
  if (countries.size !== 1 || countries.has('India')) return null
  return [...countries][0]
}

function descriptionWorksiteSignals(html) {
  const doc = document(html)
  const paragraphs = doc.nodes(node => ['p', 'li'].includes(node.tag)).map(doc.text)
  const lines = paragraphs.filter(text => locationField.test(text))
  const offices = paragraphs.filter(text => text.length <= 180)
    .map(text => ({ authoredLabel: text, location: officeAssignment.exec(text)?.[1] }))
    .filter(office => office.location)
  return { lines, offices }
}

function worksiteFromDescription({ lines, offices }) {
  if (lines.length > 1 || offices.length > 1) return null
  const office = offices[0]
  const officeCity = office && indiaCities.get(office.location.toLowerCase())
  if (lines.length === 0) return officeCity ? {
    ...office, workArrangement: null, addresses: [{ addressLocality: officeCity }], basis: 'authored-office-assignment',
  } : null
  const [authoredLabel] = lines
  const label = authoredLabel.replace(locationField, '')
  const arrangement = /\s+\((Hybrid|Onsite|On-site)\)$/i.exec(label)
  const location = norm(arrangement ? label.slice(0, arrangement.index) : label)
  const locationKey = location.toLowerCase()
  const addresses = locationKey === 'delhi/ncr location' || locationKey === 'delhi/ncr'
    ? [{ addressLocality: null, addressRegion: 'Delhi NCR' }]
    : location.split(/\s*\/\s*|\s+and\s+/i).map(value => ({ addressLocality: indiaCities.get(value.toLowerCase()) }))
  if (!addresses.length || addresses.some(address => !address.addressLocality && !address.addressRegion)
    || (office && (!officeCity || addresses.every(address => address.addressLocality !== officeCity)))) return null
  const workArrangement = arrangement ? (/^hybrid$/i.test(arrangement[1]) ? 'Hybrid' : 'Onsite') : null
  return { authoredLabel, location, workArrangement, addresses }
}

export const readDescriptionWorksite = html => worksiteFromDescription(descriptionWorksiteSignals(html))

function authoredIndiaAddresses(worksite, addresses = worksite.addresses) {
  return addresses.map(raw => ({
    raw,
    country: 'India',
    nativeCountryRaw: null,
    countryEvidence: worksite.basis ?? 'authored-location-field-with-explicit-India-city-or-region',
  }))
}

function isFutureTalentPool(title, description) {
  return /^Talent Pool(?:\s+[-–—]\s+.+)?$/i.test(title)
    && /\bregister (?:in|for) (?:our|the) talent pool\b/i.test(description)
    && /\bwhen a suitable position becomes available\b/i.test(description)
}

const contractTypeLabels = new Map([
  ['full-time', 'Full Time'], ['part-time', 'Part Time'], ['permanent', 'Permanent'],
  ['fixed-term', 'Fixed-term'], ['internship', 'Internship'],
])

function readContractType(doc, record) {
  const blocks = doc.nodes(node => hasClass(node, 'job-offer-content__contract-type'))
  const paragraphs = blocks.length === 1 ? doc.nodes(node => node.tag === 'p', blocks[0]) : []
  const visibleLabel = paragraphs.length === 2 && hasClass(paragraphs[0], 'h5')
    && doc.text(paragraphs[0]) === 'Type of contract' ? doc.text(paragraphs[1]) : null
  const ids = record['contract-type']
  const classes = Array.isArray(record.class_list) ? record.class_list.filter(text) : []
  const slugs = classes.filter(label => label.startsWith('contract-type-')).map(label => label.slice('contract-type-'.length))
  const labels = slugs.map(slug => contractTypeLabels.get(slug)).filter(Boolean)
  const idsValid = Array.isArray(ids) && ids.every(positive) && new Set(ids).size === ids.length
  const matchingTerms = idsValid && classes.includes('post-' + record.id) && ids.length === slugs.length
    && new Set(slugs).size === slugs.length && labels.length === slugs.length && labels.includes(visibleLabel)
  const visibleOnly = ids === undefined && slugs.length === 0 && [...contractTypeLabels.values()].includes(visibleLabel)
  const sourceLabels = matchingTerms ? labels : visibleOnly ? [visibleLabel] : []
  const contradictory = sourceLabels.includes('Full Time') && sourceLabels.includes('Part Time')
    || sourceLabels.includes('Permanent') && (sourceLabels.includes('Fixed-term') || sourceLabels.includes('Internship'))
  const facts = { visibleLabel, nativeTermIds: idsValid ? ids : [], nativeTermSlugs: slugs }
  if (!sourceLabels.length || contradictory) {
    const unpublished = !blocks.length && !slugs.length && (ids === undefined || idsValid && ids.length === 0)
    return { ...facts, status: unpublished ? 'unpublished' : 'unresolved', sourceEmploymentType: null, employmentType: null }
  }
  const employmentType = sourceLabels.includes('Internship') ? 'Internship' : sourceLabels.includes('Part Time') ? null
    : sourceLabels.includes('Fixed-term') ? 'Contract' : 'Full-time'
  return {
    ...facts, status: 'verified', sourceEmploymentType: sourceLabels.join(' / '), employmentType,
  }
}

function envelope(raw){const p=JSON.parse(raw);ensure(p&&p.status===200&&Array.isArray(p.body)&&p.headers&&typeof p.headers==='object'&&!p.error&&!p.errors,'Invalid native read-only REST envelope');ensure(p.headers.Allow==='GET','Native endpoint no longer a public GET collection');return p}

function readLocationTerms(raw, advertisedLocations) {
  const page = envelope(raw)
  ensure(page.headers['X-WP-Total'] === page.body.length && page.headers['X-WP-TotalPages'] === 1
    && page.body.length > 0 && page.body.length <= 100, 'Incomplete location taxonomy')
  const terms = new Map()
  for (const term of page.body) {
    const parent = term.parent ?? 0
    ensure(positive(term.id) && !terms.has(term.id) && term.taxonomy === 'location' && text(term.name) && term.name.trim()
      && Number.isSafeInteger(term.count) && term.count >= 0 && Number.isSafeInteger(parent) && parent >= 0,
    'Malformed or duplicate native location')
    terms.set(term.id, { id: term.id, name: norm(term.name), slug: term.slug, parent, nativeAdvertisedCount: term.count })
  }
  const names = new Set([...terms.values()].map(term => term.name))
  ensure(advertisedLocations.every(label => names.has(label)), 'Public selector and native location taxonomy conflict')
  return terms
}

function postDate(raw){ensure(text(raw)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw),'Missing native job-offer UTC post date');return nativeDate(raw+'Z',{required:true})}
function corporateIndiaDeclaration(html){
 const previous=document(html)
 if(previous.nodes(n=>n.tag==='h1'&&previous.text(n).includes(COMPANY)).length>=1&&previous.nodes(n=>n.tag==='a'&&n.attrs.href===INDIA&&previous.text(n)==='India').length>=1)return INDIA
 // The current marketing heading is independent of country delegation. Bind
 // the original own publisher and the visible country card's accessible label;
 // the separately labelled Delivery Platform is not the base India endpoint.
 const d=readVisibleNativeDocument(html,{strict:true})
 ensure(single(d,n=>n.tag==='link'&&n.attrs.rel==='canonical','global canonical publisher').attrs.href===CORPORATE,'Global canonical publisher changed')
 ensure(single(d,n=>n.tag==='meta'&&n.attrs.property==='og:url','global publisher URL').attrs.content===CORPORATE,'Global publisher URL changed')
 ensure(single(d,n=>n.tag==='meta'&&n.attrs.property==='og:site_name','global publisher brand').attrs.content==='Forvis Mazars Careers Group','Global publisher brand changed')
 const visibleAll=node=>node.inert?[]:[node,...node.children.filter(child=>typeof child!=='string').flatMap(visibleAll)]
 const cards=d.nodes(n=>n.tag==='div'&&hasClass(n,'locations-map__card')&&hasClass(n,'locations-map__card--grouped')).filter(card=>visibleAll(card).some(n=>n.tag==='h4'&&d.text(n)==='India'))
 const card=oneNative(cards,'Forvis Mazars visible India country card'),own=visibleAll(card)
 const heading=oneNative(own.filter(n=>n.tag==='h4'&&d.text(n)==='India'),'Forvis Mazars own India country label')
 ensure(/^locations-map-location-\d+$/.test(heading.attrs.id??'')&&d.nodes(n=>n.attrs.id===heading.attrs.id).length===1,'Missing or ambiguous original India label identity')
 const link=oneNative(own.filter(n=>n.tag==='a'&&n.attrs.href===CANONICAL_INDIA),'Forvis Mazars declared India country URL')
 ensure(JSON.stringify(Object.keys(link.attrs).sort())===JSON.stringify(['href','target','rel','class','aria-describedby'].sort())&&link.attrs['aria-describedby']===heading.attrs.id&&link.attrs.target==='_blank'&&link.attrs.rel==='noopener'&&link.attrs.class==='locations-map__card-link'&&d.text(link)==='View opportunities','Unqualified original India country control')
 return link.attrs.href
}
export function createSourceConfig({now=()=>new Date().toISOString()}={}){
 const clock=Date.parse(now());ensure(Number.isFinite(clock),'Invalid collection clock')
 let terms,advertisedLocations;const allowedDetails=new Set()
 const config={source:SOURCE,companyName:COMPANY,boardURL:listingURL(1),
  recheckAllListingPages:true,
  allowPartialOnClosingFailure:true,
  isCompleteIndiaScope:result=>result.listingRecords.length>0&&result.listingRecords.every(row=>!row.countryScopeUnresolved),
  expectedContentType:url=>url.startsWith(ORIGIN+'/wp-json/')?'application/json':'text/html',
  validateURL(value){const u=new URL(value);ensure(u.href===value&&!u.username&&!u.password&&!u.hash,'Noncanonical public endpoint');const page=u.searchParams.get('page');ensure([CORPORATE,INDIA,CANONICAL_INDIA,TERMS].includes(value)||positive(Number(page))&&Number(page)<=1000&&value===listingURL(Number(page))||allowedDetails.has(value),'Unqualified public listing/detail endpoint')},
  sameReadIdentity:(from,to)=>from===to||from===INDIA&&to===CANONICAL_INDIA,
  handoffs:[
   {url:CORPORATE,verify(html){config.handoffs[1].url=corporateIndiaDeclaration(html)}},
   {url:INDIA,verify(html){const d=document(html);ensure(d.text(single(d,n=>n.tag==='h1','India heading'))==='India','Regional country identity changed');ensure(single(d,n=>n.tag==='link'&&n.attrs.rel==='canonical','India canonical URL').attrs.href===CANONICAL_INDIA,'India canonical changed');ensure(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='https://api.w.org/'&&n.attrs.href===ORIGIN+'/wp-json/').length===1,'Advertised public REST identity missing');const select=single(d,n=>n.tag==='select'&&n.attrs.name==='location'&&hasClass(n,'job-posts__filter'),'public job location selector');advertisedLocations=d.nodes(n=>n.tag==='option',select).map(n=>d.text(n));ensure(advertisedLocations.some(l=>l.endsWith(', India')),'Explicit public India locations missing')}},
   {url:TERMS,verify(raw){terms=readLocationTerms(raw,advertisedLocations)}},
  ],
  closingHandoffs:[{url:TERMS,verify(raw){ensure(isDeepStrictEqual(readLocationTerms(raw,advertisedLocations),terms),
    'Native location taxonomy changed during collection')}}],
  parseListing(raw,url){
   ensure(terms instanceof Map,'Missing native location taxonomy');const p=envelope(raw),pageNumber=Number(new URL(url).searchParams.get('page')),total=p.headers['X-WP-Total'],pages=p.headers['X-WP-TotalPages'];ensure(Number.isSafeInteger(total)&&total>=0&&total<=100000&&Number.isSafeInteger(pages)&&pages===Math.ceil(total/100),'Native totals/pages missing or inconsistent');const lastPage=Math.max(1,pages);ensure(pageNumber<=lastPage&&p.body.length===Math.min(100,Math.max(0,total-(pageNumber-1)*100)),'Native page range does not reconcile')
   const links=new Map();if(p.headers.Link){ensure(text(p.headers.Link),'Invalid pagination links');for(const part of p.headers.Link.split(', ')){const m=/^<([^>]+)>; rel="(next|prev)"$/.exec(part);ensure(m&&!links.has(m[2]),'Unknown/duplicate native pagination link');links.set(m[2],m[1])}}
   ensure((links.get('next')||null)===(pageNumber<lastPage?listingURL(pageNumber+1):null)&&(links.get('prev')||null)===(pageNumber>1?listingURL(pageNumber-1):null),'Native navigation links disagree with totals')
   const ids=new Set(),records=p.body.map(r=>{
    ensure(r&&positive(r.id)&&!ids.has(r.id)&&r.status==='publish'&&r.type==='job-offer'&&text(r.slug)&&/^[a-z0-9-]+$/.test(r.slug),'Invalid/duplicate public job-offer identity');ids.add(r.id)
    ensure(r.link===ORIGIN+'/job-offer/'+r.slug+'/'&&text(r.title?.rendered)&&norm(r.title.rendered),'Foreign or missing native public role');ensure(Array.isArray(r.location)&&new Set(r.location).size===r.location.length&&r.location.every(id=>terms.has(id)),'Unknown native location taxonomy');ensure(r.content&&r.content.protected===false&&text(r.content.rendered),'Native public description unavailable')
    const posted=postDate(r.date_gmt);ensure(Date.parse(posted.iso)<=clock,'Future native job-offer post date');allowedDetails.add(r.link)
    const title = norm(r.title.rendered)
    const locations = r.location.map(id => terms.get(id))
    const signals = locations.length ? null : descriptionWorksiteSignals(r.content.rendered)
    const descriptionWorksite = signals && worksiteFromDescription(signals)
    const titleCountry = signals && foreignTitleCountry(title, terms)
    const authoredCountries = []
    if (descriptionWorksite && !titleCountry) authoredCountries.push('India')
    if (titleCountry && !signals.lines.length && !signals.offices.length) authoredCountries.push(titleCountry)
    const locationCountries = locations.map(term => locationCountry(term, terms))
    const countries = locations.length ? [...new Set(locationCountries.filter(Boolean))] : authoredCountries
    const countryScopeUnresolved = countries.length === 0 || locationCountries.includes(null)
    return{id:String(r.id),title,url:r.link,locations,countries,countryScopeUnresolved,descriptionWorksite,nativeWordPressRecord:r,nativePostedDate:posted}
   })
   const errors=records.filter(r=>r.countryScopeUnresolved).map(r=>({message:'A published location has unresolved country scope',rawCandidate:r}))
   return{pageNumber,lastPage,reportedTotal:total,observedRows:records.length,records,errors,nextURL:links.get('next')||null,terminationKnown:pageNumber===lastPage}
  },
  pageFingerprint:p=>JSON.stringify({total:p.reportedTotal,lastPage:p.lastPage,
    records:p.records.map(r=>r.nativeWordPressRecord).sort((a,b)=>a.id-b.id)}),candidateForIndia:r=>r.countries.includes('India'),
  parseDetail(html,row){
   const d=document(html),r=row.nativeWordPressRecord;ensure(d.nodes(n=>n.tag==='base').length===0,'Unreviewed role base URL');ensure(single(d,n=>n.tag==='link'&&n.attrs.rel==='canonical','role canonical').attrs.href===row.url,'Native role canonical conflict');ensure(d.text(single(d,n=>n.tag==='h1'&&hasClass(n,'white'),'public role title'))===row.title,'Visible/native title conflict')
   const content=single(d,n=>hasClass(n,'job-offer-content__content'),'role description area'),body=oneNative(d.nodes(n=>hasClass(n,'wysiwyg-editor'),content),'full public role description'),visible=d.inner(body);ensure(plainNativeHTML(visible).length>=100&&plainNativeHTML(r.content.rendered).length>=100,'Full native job description missing');ensure(contentKey(visible)===contentKey(r.content.rendered),'REST/public description mismatch');ensure(!/\b(?:this (?:job|position) is no longer (?:available|active)|position (?:has been|is) filled)\b/i.test(d.text(body)),'Public role visibly closed')
   const locationBlocks = d.nodes(node => hasClass(node, 'job-offer-content__location'))
   const locations = locationBlocks.flatMap(block => d.nodes(node => node.tag === 'p' && !hasClass(node, 'h5'), block).map(d.text)).filter(Boolean)
   let labels, addresses, nativeDescriptionWorksite = null
   if (row.descriptionWorksite) {
     nativeDescriptionWorksite = readDescriptionWorksite(visible)
     ensure(locationBlocks.length <= 1 && locations.length === 0 && nativeDescriptionWorksite
       && nativeDescriptionWorksite.authoredLabel === row.descriptionWorksite.authoredLabel,
     'The authored India worksite and public role location disagree')
     labels = [nativeDescriptionWorksite.location]
     addresses = authoredIndiaAddresses(nativeDescriptionWorksite)
   } else {
     ensure(locationBlocks.length === 1 && locations.length === 1 && locations[0] === row.locations[0]?.name,
       'Native taxonomy/visible primary location conflict')
     ensure(row.locations.every(term => locationCountry(term, terms) === 'India'), 'Mixed-country role scope unresolved')
     labels = locations
     const cityLabel = term => term.name.replace(/, India$/, '').replace(/ \(Delivery Platform\)$/, '')
     const cities = [...new Set(row.locations.map(cityLabel))]
     ensure(cities.every(city => ['Pune', 'Gurugram', 'Bengaluru', 'New Delhi'].includes(city)), 'Unreviewed explicit India city label')
     const explicitCities = new Set(row.locations.filter(term => country(term.name) === 'India').map(cityLabel))
     addresses = cities.map(city => explicitCities.has(city)
       ? { raw: { addressLocality: city, addressCountry: 'India' }, country: 'India', nativeCountryRaw: 'India' }
       : { raw: { addressLocality: city }, country: 'India', nativeCountryRaw: null,
         countryEvidence: 'native-location-taxonomy-parent-country' })
     const publishedWorksite = readDescriptionWorksite(visible)
     if (publishedWorksite && publishedWorksite.authoredLabel === readDescriptionWorksite(r.content.rendered)?.authoredLabel) {
       const matchingCity = publishedWorksite.addresses.some(address => cities.includes(address.addressLocality))
       ensure(matchingCity || publishedWorksite.addresses.some(address => address.addressRegion),
         'The authored India worksite contradicts the native location taxonomy')
       if (matchingCity) {
         nativeDescriptionWorksite = publishedWorksite
         const additional = publishedWorksite.addresses.filter(address => !cities.includes(address.addressLocality))
         addresses.push(...authoredIndiaAddresses(publishedWorksite, additional))
       }
     }
   }
   const button=single(d,n=>n.tag==='button'&&Object.hasOwn(n.attrs,'data-apply-button'),'inline application entry');ensure(button.attrs['data-job-id']===row.id&&norm(button.attrs['data-job-title'])===row.title&&d.text(button)==='Apply now','Inline application entry identity changed')
   const graphs=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').flatMap(n=>{const p=JSON.parse(n.raw);return p['@graph']||[p]}),web=oneNative(graphs.filter(n=>n['@type']==='WebPage'&&n.url===row.url),'native job-offer WebPage');ensure(web['@id']===row.url&&web.datePublished===r.date_gmt+'+00:00'&&web.isPartOf?.['@id']===ORIGIN+'/#website','Native public job-offer publication identity/date conflict')
   if (isFutureTalentPool(row.title, d.text(body))) {
     return { id: row.id, title: row.title, sourceURL: row.url, excluded: true,
       exclusionReason: 'native-talent-pool-for-future-openings' }
   }
   return{id:row.id,title:row.title,sourceURL:row.url,nativeListingRecord:row,nativeWordPressRecord:r,nativeLocationTerms:row.locations,nativeCountryAddresses:addresses,nativeVisibleLocationTexts:labels,nativeDescriptionWorksite,nativeContractType:readContractType(d,r),nativeVisibleDescriptionHTML:visible,nativeSchemaDescription:null,nativeWordPressDescription:r.content.rendered,nativePostedDate:row.nativePostedDate,nativeValidThrough:{raw:null,iso:null,precision:null,exact:false},nativeHiringOrganization:null,verifiedPortalBrand:COMPANY,portalBrandIdentityBasis:'official-global-careers-to-regional-India-handoff',nativeApplicationURL:row.url,nativeApplicationEntry:{type:'native-role-inline-application-entry',publicRoleURL:row.url,jobId:button.attrs['data-job-id'],jobTitle:button.attrs['data-job-title'],applicationsOpened:false},sourceRequisitionID:null,firstEverPublication:null,legalEmployer:null,sourceScopeComplete:false}
  },
 }
 return config
}
