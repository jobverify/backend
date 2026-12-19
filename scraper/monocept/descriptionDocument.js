import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {extractPdfTextWorkerCore} from '../../scraper-support/shared/pdfTextWorkerCore.js'

const reviewed=JSON.parse(readFileSync(new URL('./reviewedSurfaces.json',import.meta.url))),qualified=new WeakSet()
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('Monocept native source: '+message),{code:'MONOCEPT_NATIVE_CONTRACT'})}
const hash=value=>createHash('sha256').update(value).digest('hex'),norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const title=value=>norm(value).replace(/[\u2013\u2014]/g,'-')

// Only the exact role-owned document declared by the current reviewed native
// renderer is eligible. This is not a general URL fetch or an OCR fallback.
export function roleDescriptionDocumentURL(dto,native){
 need(dto&&typeof dto==='object'&&!Array.isArray(dto),'invalid native role document declaration')
 need(dto.JobDescriptionVideoUrl==null||dto.JobDescriptionVideoUrl==='','unreviewed additional full-description carrier')
 if(dto.JobDescriptionBlobUrl==null||dto.JobDescriptionBlobUrl==='')return null
 need(native.reviewedDocumentDescriptions===true,'unreviewed additional full-description carrier')
 const value=dto.JobDescriptionBlobUrl
 need(typeof value==='string','invalid declared description document')
 let url;try{url=new URL(value)}catch{need(false,'invalid declared description document')}
 const profile=reviewed.descriptionDocuments?.[value]
 need(url.protocol==='https:'&&url.hostname==='hiringsolutions.blob.core.windows.net'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&url.href===value&&url.pathname.startsWith('/resumebank/'+dto.JobId+'/JobDescription/')&&/^\/resumebank\/[a-f\d-]{36}\/JobDescription\/[A-Za-z\d_-]+\.pdf$/.test(url.pathname)&&profile?.jobId===dto.JobId,'unreviewed or unowned declared description document')
 return value
}

export async function qualifyDescriptionDocument(dto,native,bytes,context){
 const url=roleDescriptionDocumentURL(dto,native),profile=reviewed.descriptionDocuments?.[url]
 need(profile&&bytes instanceof Uint8Array&&bytes.length<=4*1024*1024&&Buffer.from(bytes).subarray(0,5).toString()==='%PDF-','invalid description PDF entity')
 need(hash(bytes)===profile.bodySHA256&&bytes.length===profile.bodyBytes,'description PDF entity changed')
 // The pinned text-only worker has no network resolver, eval, OCR, WASM, or
 // model fallback. The caller's end-to-end abort/deadline remains in force.
 const extraction=await extractPdfTextWorkerCore(bytes,{...context,maxPages:10})
 need(extraction.numPages===profile.pages&&extraction.pageTexts.length===profile.pages&&extraction.pageTexts.every(text=>text.length>=200)&&hash(extraction.text)===profile.textSHA256,'description PDF full text changed or incomplete')
 const binding=/\bAbout the Role\s+Job Title:\s*(.*?)\s+Location:\s*(.*?)\s+Job Description:/i.exec(norm(extraction.text))
 need(binding&&title(binding[1])===title(dto.JobTitle)&&norm(binding[2])===profile.roleLocation&&/HTTP:\/\/WWW\.MONOCEPT\.COM/i.test(extraction.text),'description PDF role/employer/location binding changed')
 const proof={jobId:dto.JobId,url,bodySHA256:profile.bodySHA256,bodyBytes:bytes.length,rawBodyBase64:Buffer.from(bytes).toString('base64'),text:extraction.text,pageTexts:extraction.pageTexts,pages:extraction.pages,numPages:extraction.numPages,parser:extraction.parser,cleanup:extraction.cleanup,roleLocation:profile.roleLocation,countries:profile.countries,nativeAddresses:profile.nativeAddresses,geographyReferences:profile.geographyReferences,ocrUsed:false,localModelsUsed:false}
 qualified.add(proof);return proof
}

export function isQualifiedDescriptionDocument(proof,dto,native){
 return Boolean(proof&&qualified.has(proof)&&native.reviewedDocumentDescriptions===true&&proof.jobId===dto.JobId&&proof.url===dto.JobDescriptionBlobUrl)
}
