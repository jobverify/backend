import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,oneNative,nativeDate,plainNativeHTML} from '../../scraper-support/shared/nativeJobPosting.js'
import {fetchSmartRecruitersDetail} from '../../scraper-support/apiPortal/smartRecruitersDetail.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
export const SOURCE='abbvie',COMPANY='AbbVie',OFFICIAL='https://careers.abbvie.com/en/job/senior-payroll-specialist-in-bengaluru-ka-jid-34541',API='https://api.smartrecruiters.com/v1/companies/AbbVie/postings',BINDING=API+'/f4c48885-c0b4-4336-9afd-fb1783119848',BOARD=API+'?limit=100&offset=0&country=in'
export const CAREERS_ROOT='https://careers.abbvie.com/en/'
const ensure=(v,m)=>requireNative(v,'AbbVie: '+m),object=v=>v&&typeof v==='object'&&!Array.isArray(v),uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,valid=p=>object(p)&&!p.error&&p.success!==false&&!(Array.isArray(p.errors)&&p.errors.length)
const fingerprint=p=>JSON.stringify(p.records.map(r=>[r.id,r.title,r.nativeListingRecord]))
const descriptionPlaceholder = /^(?:n\/?a|none|tba|tbd|(?:enter (?:the )?)?job description|to be (?:announced|confirmed|determined|provided))[\s.!…]*$/i
const closedRole = /\b(?:this (?:job|position|vacancy|requisition) (?:is no longer (?:available|active)|has (?:now )?expired)|position (?:has been|is) filled)\b/i

function hasNativeRoleDescription(html) {
  if (typeof html !== 'string') return false
  const text = plainNativeHTML(html)
  return /\p{L}/u.test(text) && !descriptionPlaceholder.test(text) && !closedRole.test(text)
}

function employmentTypeLabel(detail, listing) {
  const detailLabel = typeof detail?.label === 'string' ? detail.label.trim() : ''
  const listingLabel = typeof listing?.label === 'string' ? listing.label.trim() : ''
  if (detailLabel && listingLabel && (
    detailLabel.toLowerCase() !== listingLabel.toLowerCase()
    || (detail.id && listing.id && detail.id !== listing.id)
  )) return null
  return detailLabel || listingLabel || null
}

function verifyPublicRolePage(html, postingURL, row) {
  const doc = readNativeDocument(html)
  const canonical = oneNative(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'public role canonical')
  const meta = (attribute, value) => oneNative(doc.nodes(node => node.tag === 'meta' && node.attrs[attribute] === value), value).attrs.content
  const title = oneNative(doc.nodes(node => node.tag === 'h1' && node.attrs.itemprop === 'title'), 'public role title')
  ensure(canonical.attrs.href === postingURL && meta('property', 'og:url') === postingURL
    && meta('property', 'og:site_name') === COMPANY && norm(doc.text(title)) === row.title,
  'Public role page identity changed')
  ensure(meta('itemprop', 'addressCountry') === 'India'
    && norm(meta('itemprop', 'addressLocality')) === norm(row.nativeListingRecord.location.city), 'Public role location does not match the India listing')
  const apply = oneNative(doc.nodes(node => node.tag === 'a' && node.attrs.id === 'st-apply'), 'public apply control')
  const visibleText = doc.text(doc.nodes(node => node.tag === 'root')[0])
  ensure(apply.attrs['data-sr-track'] === 'apply' && (apply.attrs.class || '').split(/\s+/).includes('js-oneclick')
    && !Object.hasOwn(apply.attrs, 'disabled') && apply.attrs['aria-disabled'] !== 'true'
    && doc.text(apply) === "I'm interested" && !closedRole.test(visibleText)
    && !/\b(?:no longer (?:accepting applications|available)|this (?:job|position|vacancy) is closed)\b/i.test(visibleText),
  'Public role is closed or lacks an enabled application control')
  return { url: postingURL, applicationControl: 'st-apply' }
}

function publicURL(value,id,{application=false}={}){const u=new URL(value);ensure(u.origin==='https://jobs.smartrecruiters.com'&&!u.username&&!u.password&&!u.hash&&new RegExp('^/AbbVie/'+id+'(?:-[^/]+)?$').test(u.pathname),'Native public role/company mismatch');ensure(application?u.searchParams.size===1&&u.searchParams.get('oga')==='true':!u.search,'Native application/public role controls changed');return u.href}
export function createSourceConfig({now=()=>new Date().toISOString()}={}){
 const current=Date.parse(now());ensure(Number.isFinite(current),'Invalid clock');let official,officialURL=null,bindingURL=null
 const publicRoleURLs = new Set()
 function release(value){const p=nativeDate(value,{required:true});ensure(Date.parse(p.iso)<=current,'Native posting date in future');return p}
 function rowContract(r){ensure(valid(r)&&typeof r.id==='string'&&/^\d{12,20}$/.test(r.id)&&uuid.test(r.uuid||'')&&uuid.test(r.jobAdId||'')&&typeof r.name==='string'&&norm(r.name)&&/^R\d+$/.test(r.refNumber||''),'Native row identity/title/requisition missing');ensure(r.company?.identifier===COMPANY&&r.company?.name===COMPANY&&r.visibility==='PUBLIC'&&r.ref===API+'/'+r.id,'Native company/public listing scope conflict');ensure(object(r.location)&&r.location.country==='in'&&typeof r.location.city==='string'&&r.location.city.trim()&&typeof r.location.fullLocation==='string'&&r.location.fullLocation.endsWith(', India')&&norm(r.location.fullLocation.split(',')[0])===norm(r.location.city),'Native explicit India country/locality missing or conflicting');release(r.releasedDate);return r}
 const config={source:SOURCE,companyName:COMPANY,boardURL:BOARD,sameReadIdentity:(a,b)=>a===b,
  recheckAllListingPages: true, allowPartialOnClosingFailure: true,
  isCompleteIndiaScope: result => result.nativeReportedTotal > 0 && result.exclusions.length === 0,
  expectedContentType:url=>[CAREERS_ROOT,officialURL].includes(url)||publicRoleURLs.has(url)?'text/html':'application/json',
  validateURL(value){if([CAREERS_ROOT,officialURL,bindingURL].includes(value)||publicRoleURLs.has(value))return;const u=new URL(value);ensure(u.origin==='https://api.smartrecruiters.com'&&!u.username&&!u.password&&!u.hash,'Unqualified native host');if(u.pathname===new URL(API).pathname){ensure(u.searchParams.size===3&&u.searchParams.get('limit')==='100'&&u.searchParams.get('country')==='in'&&/^(?:0|[1-9]\d*)$/.test(u.searchParams.get('offset')||'')&&Number(u.searchParams.get('offset'))%100===0&&Number(u.searchParams.get('offset'))<10000,'Native pagination scope changed');return}ensure(new RegExp('^'+new URL(API).pathname+'/[0-9]{12,20}$').test(u.pathname)&&!u.search,'Unqualified native public detail')},
  handoffs:[{url:CAREERS_ROOT,verify(html){
   const d=readNativeDocument(html);ensure(d.nodes(n=>n.tag==='title').some(n=>/\bAbbVie\b/i.test(n.raw||'')),'Official careers publisher changed');
   const roles=[];for(const node of d.nodes(n=>n.tag==='a'&&n.attrs.href)){let url;try{url=new URL(node.attrs.href,CAREERS_ROOT)}catch{continue}
    if(url.origin==='https://careers.abbvie.com'&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/en\/job\/[^/]+-jid-\d+$/.test(url.pathname))roles.push(url.href)}
   ensure(roles.length>0,'Official careers page has no current public role binding');officialURL=[...new Set(roles)][0]
  }},{get url(){return officialURL},verify(html){const d=document(html),p=oneNative(d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json').map(n=>JSON.parse(n.raw)).filter(p=>p['@type']==='JobPosting'),'AbbVie official JobPosting');
   ensure(p.url===officialURL&&p.hiringOrganization?.name===COMPANY&&p.identifier?.name===COMPANY&&uuid.test(p.identifier.value||''),'Official native job-ad binding changed');
   ensure(norm(p.title)===d.text(oneNative(d.nodes(n=>n.tag==='h1'),'AbbVie official title'))&&hasNativeRoleDescription(p.description),'Official title/description missing');official={id:p.identifier.value,title:norm(p.title),date:p.datePosted};bindingURL=API+'/'+official.id
  }},{get url(){return bindingURL},verify(raw){const p=JSON.parse(raw);ensure(official&&valid(p)&&p.company?.identifier===COMPANY&&p.company?.name===COMPANY&&p.jobAdId===official.id&&norm(p.name)===official.title&&/^R\d+$/.test(p.refNumber||''),'Official job-ad/native API identity conflict');const native=release(p.releasedDate);ensure(Number.isFinite(Date.parse(official.date))&&native.iso.slice(0,19)===new Date(official.date).toISOString().slice(0,19),'Official/native posting-date conflict')}}],
  parseListing(raw, url) {
    const p = JSON.parse(raw)
    const offset = Number(new URL(url).searchParams.get('offset'))
    ensure(valid(p) && Array.isArray(p.content) && p.offset === offset && p.limit === 100
      && Number.isSafeInteger(p.totalFound) && p.totalFound >= 0 && p.totalFound <= 10000,
    'Native page metadata missing')
    ensure(p.content.length === Math.min(100, Math.max(0, p.totalFound - offset)), 'Native page count contradicts total')

    const errors = [], records = []
    for (const r of p.content) {
      try {
        rowContract(r)
        const nativeListingRecord = {
          id: r.id,
          uuid: r.uuid,
          jobAdId: r.jobAdId,
          refNumber: r.refNumber,
          title: r.name,
          company: r.company,
          location: r.location,
          releasedDate: r.releasedDate,
          typeOfEmployment: r.typeOfEmployment ?? null,
          visibility: r.visibility,
          ref: r.ref,
        }
        records.push({ id: r.id, title: norm(r.name), url: r.ref, locations: [r.location.fullLocation], nativeListingRecord })
      } catch (error) {
        errors.push({ message: error.message, rawCandidate: { id: r?.id, title: r?.name, location: r?.location } })
      }
    }
    return {
      pageNumber: offset / 100 + 1,
      lastPage: Math.max(1, Math.ceil(p.totalFound / 100)),
      reportedTotal: p.totalFound,
      observedRows: p.content.length,
      records,
      errors,
      nextURL: offset + p.content.length < p.totalFound ? API + '?limit=100&offset=' + (offset + 100) + '&country=in' : null,
      terminationKnown: true,
    }
  },
  pageFingerprint: fingerprint,
  candidateForIndia: () => true,
  async parseDetail(raw, row, { read }) {
    const p = JSON.parse(raw), r = row.nativeListingRecord
    ensure(valid(p) && p.id === r.id && p.uuid === r.uuid && p.jobAdId === r.jobAdId
      && p.refNumber === r.refNumber && norm(p.name) === row.title && p.releasedDate === r.releasedDate,
    'Native listing/detail identity or publication conflict')
    ensure(p.company?.identifier === COMPANY && p.company?.name === COMPANY && p.active === true
      && p.visibility === 'PUBLIC' && uuid.test(p.jobId || ''), 'Inactive/private/foreign native role')
    ensure(JSON.stringify(p.location) === JSON.stringify(r.location), 'Native detail country/location conflict')

    const posted = release(p.releasedDate)
    const postingURL = publicURL(p.postingUrl, row.id)
    const applyURL = publicURL(p.applyUrl, row.id, { application: true })
    const description = p.jobAd?.sections?.jobDescription?.text
    let content = { jobDescription: null, minimumQualification: null }, publicRolePage = null
    if (typeof description === 'string' && !description.trim()) {
      ensure(new URL(applyURL).pathname === new URL(postingURL).pathname, 'Public role application path changed')
      publicRoleURLs.add(postingURL)
      publicRolePage = verifyPublicRolePage(await read(postingURL), postingURL, row)
    } else {
      ensure(hasNativeRoleDescription(description), 'Missing/closed native role description')
      content = await fetchSmartRecruitersDetail({
        publicUrl: postingURL,
        expectedCompany: COMPANY,
        expectedCountry: 'in',
        expectedLocation: r.location.city,
        fetchJson: async url => {
          ensure(url === row.url, 'Shared detail replay identity mismatch')
          return p
        },
      })
      ensure(!closedRole.test(plainNativeHTML(content.jobDescription)), 'Missing/closed native role description')
    }

    return {
      id: row.id,
      title: row.title,
      sourceURL: postingURL,
      nativeListingRecord: r,
      nativeJobPosting: null,
      nativeHiringOrganization: { name: p.company.name, identifier: p.company.identifier },
      nativeCountryAddresses: [{
        raw: { addressLocality: p.location.city, addressRegion: p.location.region, addressCountry: p.location.country },
        country: 'India',
        nativeCountryRaw: p.location.country,
        nativeLocation: p.location,
      }],
      nativeVisibleLocationTexts: [p.location.fullLocation],
      nativeSchemaDescription: null,
      nativeVisibleDescriptionHTML: content.jobDescription,
      ...(publicRolePage && { publicRolePage }),
      nativePostedDate: posted,
      nativeValidThrough: nativeDate(null),
      nativeApplicationURL: applyURL,
      sourceRequisitionID: p.refNumber,
      minimumQualification: content.minimumQualification,
      employmentType: employmentTypeLabel(p.typeOfEmployment, r.typeOfEmployment),
      nativeSmartRecruitersPosting: {
        id: p.id,
        uuid: p.uuid,
        jobId: p.jobId,
        jobAdId: p.jobAdId,
        refNumber: p.refNumber,
        releasedDate: p.releasedDate,
        location: p.location,
        company: p.company,
        typeOfEmployment: p.typeOfEmployment ?? null,
        postingUrl: p.postingUrl,
        applyUrl: p.applyUrl,
      },
      applicationsVisited: false,
      firstEverPublication: null,
      legalEmployer: null,
      sourceScopeComplete: false,
    }
  },
 }
 return config
}
