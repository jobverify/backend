import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,beginCurrentDeadline,need} from './currentRead20261219.js'
import {currentCorporateProfile,matchesCurrentCorporateHome,readCurrentCorporatePhase} from './currentCorporate20261229.js'
import profile from './currentProfile20261219.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'
const SOURCE='joshtechnologygroup',COMPANY='Josh Technology Group',CAREERS=profile.corporateCareers
const rootOf=doc=>doc.nodes(n=>n.tag==='root')[0]
const plain=value=>{if(!value)return'';const doc=readVisibleNativeDocument('<html><body>'+value+'</body></html>',{strict:true});return doc.text(rootOf(doc))}
const corporateCSS=originals=>originals.filter(p=>p.kind==='stylesheet'&&new URL(p.url).hostname==='joshtechnologygroup.com').map(p=>p.body).join('\n')
function visible(html,css){return readVisibleNativeDocument(html.replace('</head>','<style>'+css+'</style></head>'),{strict:true})}
function qualifyRole(binding,opening,closing){
 const a=opening.roles[binding.nativeJobID],b=closing.roles[binding.nativeJobID],holds=[]
 if(!a?.corporateReviewed||!b?.corporateReviewed)holds.push('whole-first-party-role-context-changed')
 if(!a?.shellReviewed||!b?.shellReviewed)holds.push('whole-declared-native-shell-context-changed')
 if(!a?.native||!b?.native)holds.push('native-model-unavailable-or-malformed')
 else{
  if(!isDeepStrictEqual(a.native,b.native))holds.push('whole-native-opening-closing-model-changed')
  if(!isDeepStrictEqual(a.native,binding.expectedNativeModel)||!isDeepStrictEqual(b.native,binding.expectedNativeModel))holds.push('unreviewed-whole-native-role-criteria-country-or-context')
 }
 if(holds.length)return{binding,holds,opening:a,closing:b,qualified:false,nativeModelReviewed:false,nativeCountryQualified:false,sourceDetailComplete:false,sourceCountryInferredFromCity:false}
 const model=a.native,position=model.positions[0],job=position.job,locations=job.locations
 need(model.company_name===COMPANY&&model.registration_information.registration_link===binding.applyURL&&job.id===binding.nativeJobID,'reviewed public native identity contradicts its corporate declaration')
 need(locations.length>0&&locations.every(l=>l.country.name==='India')&&model.registration_information.is_registrations_open===true&&model.registration_information.is_registrations_enabled===true,'reviewed native role country or open state changed')
 const css=corporateCSS(opening.originals),page=opening.originals.find(p=>p.url===binding.corporateURL),doc=visible(page.body,css)
 const renderedRoleHeadingCount=doc.nodes(n=>n.tag==='h1'&&doc.text(n)===binding.corporateTitle).length,renderedApplyCount=doc.nodes(n=>n.tag==='a'&&n.attrs.href===binding.applyURL&&doc.text(n)==='Apply Now').length
 const nativeDescription=plain(job.description);need(nativeDescription&&nativeDescription===readNativeDocument(job.description).text(rootOf(readNativeDocument(job.description))),'native criteria contain hidden or unqualified original content')
 // This finite reviewed model contains every original field, including empty
 // carriers. Any future extra/changed clause, media, location or field is held.
 const sections=[nativeDescription,'Employment type: '+position.type_display,'Experience: '+job.experience_required,'Location: '+locations.map(l=>[l.city?.name,l.state?.name,l.country?.name].filter(Boolean).join(', ')).join('; '),'CTC (INR per annum): '+job.ctc+' - '+job.ctc_max,'Fixed gross pay (INR per annum): '+job.gross_pay+' - '+job.gross_pay_max,'Bond details: '+job.bond,'Probation period details: '+job.probation_period_detail,'Eligibility criteria:\n'+model.eligibility_criteria]
 // Native JSON identity/country does not prove the complete conditional CSS,
 // Angular and Next renderer context. Preserve the whole model as an observed
 // role; do not promote an initially conservative visibility projection.
 holds.push('complete-renderer-CSS-and-application-context-unqualified')
 return{binding,holds,opening:a,closing:b,qualified:false,nativeModelReviewed:true,nativeEmployerQualified:true,nativeCountryQualified:true,nativeCountry:'India',sourceDetailComplete:false,sourceCountryInferredFromCity:false,renderedRoleHeadingCount,renderedApplyCount,nativeCriteriaText:sections.join('\n\n')}
}
function finish(jobs,audit,io,verifiedAt){
 const capped=audit.outputCapped?';output-cap':''
 jobs=attachInventoryEvidence(jobs,{status:'coverage-gap',surface:audit.surface??CAREERS,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt,reason:audit.holds.join(';')+capped})
 jobs=attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedRecordCount,sourceScopeComplete:false})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true});io.check();return jobs
}
export async function runCurrentJosh(options={},entry=beginCurrentDeadline(),config={}){
 const documents=[...profile.documents,...currentCorporateProfile.documents]
 const redirects=Object.fromEntries(documents.filter(p=>p.location).map(p=>[p.url,{status:p.status,target:p.location}])),io=createCurrentReader(options,documents.map(p=>[p.url,p.kind]),{entry,maxReads:58,redirects})
 let completionReady=false;const audit={source:SOURCE,recordKind:'vacancy-rows',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,publisherProgramsExecuted:false,browserEquivalent:false,wholeBrowserProgrammeDependencyQualified:false,holds:profile.permanentHolds,observedRecordCount:0,qualifiedIndiaRecords:0,heldRecords:[],originalModels:{opening:null,closing:null}}
 try{
  const maxJobs=config.maxJobs??null;io.check();need(maxJobs===null||Number.isSafeInteger(maxJobs)&&maxJobs>=0,'invalid source output cap')
  if(maxJobs===0){audit.outputCapped=true;const jobs=finish([],audit,io,null);completionReady=true;return jobs}
  const acquire=async phaseName=>{
   const phase={originals:[],roles:Object.fromEntries(profile.roles.map(r=>[r.nativeJobID,{}]))};audit.originalModels[phaseName]=phase
   for(const expected of profile.documents){
    const role=profile.roles.find(r=>[r.corporateURL,r.applyURL,r.nativeURL].includes(expected.url)),state=role?phase.roles[role.nativeJobID]:null
    if(role&&expected.url!==role.corporateURL&&(!state.corporateReviewed||expected.url===role.nativeURL&&!state.shellReviewed)){state.notReadBecauseAuthorityHeld=true;continue}
    const page=await io.read(expected.url),original={url:expected.url,kind:expected.kind,status:page.status,sha256:page.sha256,body:page.text};phase.originals.push(original);io.check()
    if(expected.url===currentCorporateProfile.physicalHomepage&&matchesCurrentCorporateHome(page)){
      const current=await readCurrentCorporatePhase(io,phase.originals)
      audit.originalModels[phaseName]=current
      return current
    }
    if(expected.kind==='json'){
     try{state.native=JSON.parse(page.text)}catch{state.parseError='malformed native JSON'}continue
    }
    const reviewed=page.status===expected.status&&page.sha256===expected.sha256
    if(role){if(expected.url===role.corporateURL)state.corporateReviewed=reviewed;else state.shellReviewed=reviewed;continue}
    need(reviewed,'unreviewed whole publisher/native programme, stylesheet, template or redirect context: '+expected.url)
   }
   const home=phase.originals.find(p=>p.url==='https://joshtechnologygroup.com/'),careers=phase.originals.find(p=>p.url===profile.physicalCareers),homeDoc=visible(home.body,corporateCSS(phase.originals)),careersDoc=visible(careers.body,corporateCSS(phase.originals))
   const rawHome=readNativeDocument(home.body),rawCareers=readNativeDocument(careers.body),careerLink=n=>n.tag==='a'&&['/careers','/careers/','https://www.joshtechnologygroup.com/careers/'].includes(n.attrs.href)
   need(activeHead(home.body).titles[0]===COMPANY&&rawHome.nodes(careerLink).length>0,'current authored publisher careers declaration unavailable')
   const rows=rawCareers.nodes(n=>n.tag==='a'&&rawCareers.hasClass(n,'opening-row'));need(rows.length===2&&profile.roles.every(r=>rows.some(n=>new URL(n.attrs.href,profile.physicalCareers).href===r.corporateURL)),'current authored opening-row identities changed')
   phase.renderedVisibility={qualified:false,reason:'full-current-conditional-Tailwind-CSS-and-client-renderer-context-unqualified-not-proven-hidden',authoredHomeCareerLinks:rawHome.nodes(careerLink).length,strictCSSProjectedHomeCareerLinks:homeDoc.nodes(careerLink).length,authoredOpeningRows:rows.length,strictCSSProjectedOpeningRows:careersDoc.nodes(n=>n.tag==='a'&&careersDoc.hasClass(n,'opening-row')).length}
   io.check();return phase
  }
  const opening=await acquire('opening'),closing=await acquire('closing')
  if(opening.currentCorporate||closing.currentCorporate){
   need(opening.currentCorporate&&closing.currentCorporate&&isDeepStrictEqual(opening,closing),'current opening and closing first-party evidence changed')
   Object.assign(audit,{surface:opening.surface,holds:opening.holds,observedRecordCount:opening.roles.length,nativeExplicitIndiaRecords:0,
    heldRecords:opening.roles,nativeRecords:opening.roles,currentCorporateCohortMatched:true,fullNativeModelClosingEqual:false,outputCapped:false})
   const jobs=finish([],audit,io,new Date().toISOString());completionReady=true;return jobs
  }
  audit.observedRecordCount=profile.roles.length
  const reconciled=profile.roles.map(r=>qualifyRole(r,opening,closing));audit.fullNativeModelClosingEqual=isDeepStrictEqual(opening,closing);audit.heldRecords=reconciled; audit.nativeRecords=reconciled.map(r=>({jobId:r.binding.nativeJobID,corporateURL:r.binding.corporateURL,authoredCanonical:r.binding.authoredCanonical,applyURL:r.binding.applyURL,nativeURL:r.binding.nativeURL,originalOpening:r.opening?.native??null,originalClosing:r.closing?.native??null,qualified:false,nativeModelReviewed:r.nativeModelReviewed,nativeEmployerQualified:r.nativeEmployerQualified??false,nativeCountryQualified:r.nativeCountryQualified,nativeCountry:r.nativeCountry??null,sourceCountryInferredFromCity:false,sourceDetailComplete:false,postingDate:null,sourcePostingDateBasis:null,sourceRegistrationOpeningDate:r.opening?.native?.registration_information?.registrations_open_datetime??null,nativeCriteriaText:r.nativeCriteriaText??null,holds:r.holds}))
  const observedAt=new Date().toISOString();audit.nativeExplicitIndiaRecords=reconciled.filter(r=>r.nativeCountryQualified).length;audit.qualifiedIndiaRecords=0;audit.outputCapped=false
  const jobs=finish([],audit,io,observedAt)
  io.check();completionReady=true;return jobs
 }catch(error){if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true});throw error}
 finally{io.close({checkCompletion:completionReady})}
}
