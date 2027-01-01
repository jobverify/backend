import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
export const SOURCE='gailindia',COMPANY='GAIL India',BOARD='https://www.gailonline.com/Vacancies.html'
export const MAX_NOTICE_READS=46
export const MANSHARAMPURA_NOTICE='https://www.gailonline.com/careers/currentOpnning/Detailed_Instruction_for_Engagement_of_Medical_Consultant_09052025.pdf'
export const GATE_2021_ADVERTISEMENT='https://www.gailonline.com/careers/DETAILED-ADVERTISEMENT-FOR-WEBSITE-GATE%202021%20(2).pdf'
const ensure=(value,message)=>requireNative(value,'GAIL: '+message)
const date=value=>{
 const m=/^(\d{2})[.\/-](\d{2})[.\/-](\d{4})$/.exec(value||'')
 return m?nativeDate(`${m[3]}-${m[2]}-${m[1]}`,{required:true}):null
}
const indiaOffsetMinutes=330
const monthNames='January February March April May June July August September October November December'.split(' ')
const gateTitle=/^CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE THROUGH GATE-(\d{4})$/i
const legacyGateTitle=/^CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE (?:- )?(\d{4})$/i
const gateRequisition=/^GAIL\/OPEN\/ET\/\d+[A-Z]?\/\d{4}$/
const normalizeGateText=value=>norm(value).replace(/[\u2010-\u2014]/g,'-')
function gateCycle(title,id){
 if(!gateRequisition.test(id??''))return null
 const normalized=normalizeGateText(title??'')
 return Number((gateTitle.exec(normalized)??legacyGateTitle.exec(normalized))?.[1])||null
}
const nextIndiaDay=day=>new Date(Date.parse(day.iso)+(1440-indiaOffsetMinutes)*60000).toISOString()
const deadlineRevision=/\b(?:addendum|corrigendum|extension|extend(?:ed|s)?|re[- ]?open(?:ed|ing)?|reschedul\w*|revis(?:ed|ion))\b/i
const missingRequisition=/^[-\u2010-\u2015]+$/
const regionalMedicalID=/^GAIL\/(BHOPAL|KCS|VIJP)\/MED\/PART CONSL\/\d+\/\d{4}$/i
const kolkataMedicalID=/^GAIL\/KOLKATA\/HR\/MEDICAL_CONSULTANT\/\d{4}\/\d+$/
const vijaipurApplicationID=/^GAIL\/VIJP\/MED\/CONSUL\/\d{4}$/
const ranchiAuthorityID=/^GAIL\/CA\/Jharkhand\/Temporary Tenure\/\s*\d{4}$/i
const noticeTitle=value=>normalizeGateText(value).replace(/\s*-\s*/g,'-').toLowerCase()
const gandharFactoryTitle='REQUIREMENT OF FULL TIME FACTORY MEDICAL OFFICER ON TEMPORARY TENURE BASIS'
const gandharFactoryID=/^GAIL\/GDR\/OPEN\/HR\/MED\/\d{4}$/i
const pataMedicalID=/^GAIL\/Pata\/MS\/(?:Temporary\/Med Professionals(?: AFIH)?\/\d{2}-\d{2}(?:\/\d+)?|Contract\/Medical Professionals\/\d{2}\/(?:\d{4}|\d{2}-\d{2}))$/i
const pataTitles=new Map([
 ['REQUIREMENT OF FULL TIME SHIFT DUTY FACTORY MEDICAL OFFICER (AFIH CERTIFIED) ON TEMPORARY TENURE BASIS',
  'Full Time Shift Duty Factory Medical Officer (AFIH Certified)'],
 ['REQUIREMENT OF FULL TIME SHIFT DUTY MEDICAL OFFICER (SDMO) AND FULL TIME PATHOLOGIST ON TEMPORARY TENURE BASIS',
  'Full Time Shift Duty Medical Officer and Full Time Pathologist'],
 ['REQUIREMENT OF FULL TIME SHIFT DUTY MEDICAL OFFICER (SDMO) ON TEMPORARY TENURE BASIS', 'Full Time Shift Duty Medical Officer'],
 ['Recruitment of Visiting Medical Consultants (Part-time) on Temporary Tenure Basis at Dhanwantri Hospital, GAIL Gaon, Dibiyapur, Auraiya, UP',
  'Visiting Medical Consultants (Part-time)'],
 ['Recruitment of Medical Consultants on Temporary Tenure Basis','Medical Consultants'],
])
const consultantNoticeTitle=/^WALK-IN INTERVIEW FOR (?:A )?PART[ -]TIME MEDICAL CONSULTANT ON TEMPORARY TENURE BASIS(?: AT GAIL, BENGALURU)?$/i
const bengaluruConsultantID=/^GAIL\/Bengaluru\/Part time\/Doctor\/\d{4}$/i
const consultantNoticeFormats=[
 {id:/^GAIL\/Mumbai\/HR\/MEDICAL_CONSULTANT\/\d{4}\/\d+$/i,venue:/Navi Mumbai, Maharashtra, 400614$/i,layout:'reporting-table'},
 {id:/^GAIL\/Ranchi\/Part time\/Doctor\/\d{4}$/i,venue:/Ranchi, Jharkhand\s*-\s*834002$/i,layout:'reporting-table'},
 {id:/^GAIL\/BHUBANESWAR\/MEDICALCONSULTANT\/PART-TIME\/\d{4}$/i,venue:/Bhubaneswar, Odisha, 752101$/i,layout:'interview-instructions'},
 {id:bengaluruConsultantID,venue:/Bengaluru\s*[-\u2010-\u2014]\s*560092$/i,layout:'interview-instructions'},
]
const consultantFormat=row=>consultantNoticeFormats.find(format=>format.id.test(row.id))
const revisedRecruitmentID=/^GAIL\/OPEN\/MISC\/\d+\/\d{4}$/
const archivedRecruitments=new Map([
 ['CAREER OPPORTUNITIES IN VARIOUS DISCIPLINES FOR NON-EXECUTIVES',
  {id:revisedRecruitmentID,pages:23,category:'non-executive',heading:'CAREER OPPORTUNITIES IN VARIOUS DISCIPLINES'}],
 ['SPECIAL RECRUITMENT DRIVE FOR SC/ST/OBC (NCL)/PwBD CANDIDATES IN VARIOUS DISCIPLINES',
  {id:/^GAIL\/OPEN\/SRD\/\d+\/\d{4}$/,pages:28,category:'special recruitment drive'}],
 ['CAREER OPPORTUNITIES IN MEDICAL SERVICES',
  {id:/^GAIL\/OPEN\/MED\/\d+\/\d{4}$/,pages:11,category:'medical'}],
])
const gate2021ID='GAIL/OPEN/ET/1/2020'
const gate2021Corrigendum='https://www.gailonline.com/careers/currentOpnning/GATE%20Corrigendum%202021.pdf'
const unnumberedRecruitments=new Map([
 ['Walk-In interview for Visiting Doctor at G. Konduru, Vijayawada, Krishna District',{
  url:'https://www.gailonline.com/careers/currentOpnning/G%20KONDURU%20AMA%20ADVT%20ENG%20DETAILED.pdf',
  pages:1,category:'medical',roleTitle:'Part-Time Medical Consultant (Visiting Doctor)',
 }],
 ['Requirement of Retired Revenue Personnel',{
  url:'https://www.gailonline.com/careers/currentOpnning/Retired_Revenue_personal_AD_approved_format_May_2020_Eng.pdf',
  pages:2,category:'revenue personnel',roleTitle:'Retired Revenue Personnel',
 }],
])
const mansharampuraMedicalID=/^GAIL\/MANSARAMPURA\/MEDICAL CONSULTANT\/\d{4}$/i
const mansharampuraTitle='ENGAGEMENT OF MEDICAL CONSULTANT (Purely on Contract Basis)'
const pesbDirectorTitles=new Map([
 ['Selection for the post of Director (HR), GAIL (India) Limited','Director (Human Resources)'],
 ['Selection for the post of Director (BD), GAIL (India) Limited','Director (Business Development)'],
])
const pesbCMD={
 id:'6/14/2021-PESB',
 title:'SELECTION FOR THE POST OF CMD, GAIL (INDIA) LIMITED',
 detailURL:'https://www.gailonline.com/careers/currentOpnning/MainAdvertisementCMDGAIL.pdf',
 corrigendumURL:'https://www.gailonline.com/careers/currentOpnning/CMDGAILcorrigendum.pdf',
 issuedOn:'2022-01-20',
 // The scanned PESB corrigendum changes experience criteria and retains the original application deadline.
 corrigendumSHA256:'b874085e78f537913008465b28bd292aaf3af44ce21b60652a1970164af29045',
}

function declaredPDF(row,label){
 const matches=row.links.filter(link=>label.test(link.text)&&/\.pdf$/i.test(link.url))
 return matches.length===1?matches[0].url:null
}

function archiveDeadlineCandidate(row,rows,clock){
 if(!row.title||!row.advertisedLastDate||row.advertisedLastDate.iso<row.postedDate.iso
  ||Date.parse(nextIndiaDay(row.advertisedLastDate))>clock||deadlineRevision.test(row.title))return null
 if(row.title===gandharFactoryTitle&&missingRequisition.test(row.id??'')){
  if(row.links.some(link=>deadlineRevision.test(link.text)))return null
  const detailURL=declaredPDF(row,/^Brief Advertisement PDF(?: \([^)]*\))?$/i)
  return detailURL?{...row,detailURL,archiveDeadlineKind:'gandhar-medical'}:null
 }
 if(row.id===pesbCMD.id&&row.title===pesbCMD.title){
  const detailURL=declaredPDF(row,/^Brief Advertisement PDF(?: \([^)]*\))?$/i)
  const corrigendumURL=declaredPDF(row,/^Corrigendum$/i)
  const conflicting=rows.some(other=>other!==row&&(other.id===row.id
   ||other.nativeText.includes(row.id)&&deadlineRevision.test(other.nativeText)))
  if(!conflicting&&detailURL===pesbCMD.detailURL&&corrigendumURL===pesbCMD.corrigendumURL
   &&row.links.filter(link=>deadlineRevision.test(link.text)).length===1){
   return {...row,detailURL,corrigendumURL,archiveDeadlineKind:'pesb-recruitment'}
  }
 }
 if(row.title!=='CAREER OPPORTUNITIES IN VARIOUS DISCIPLINES'||!revisedRecruitmentID.test(row.id??''))return null
 const id=row.id.toLowerCase()
 if(rows.some(other=>other!==row&&(other.id?.toLowerCase()===id
  ||other.nativeText.toLowerCase().includes(id)&&deadlineRevision.test(other.nativeText))))return null
 const revisions=row.links.filter(link=>deadlineRevision.test(link.text))
 if(revisions.length!==2)return null
 const detailURL=declaredPDF(row,/^Revised Detailed Advertisement$/i)
 const corrigendumURL=declaredPDF(row,/^Corrigendum$/i)
 return detailURL&&corrigendumURL?{...row,detailURL,corrigendumURL,archiveDeadlineKind:'revised-recruitment'}:null
}

function closedGateSuccessor(row,rows,clock){
 const id=/^GAIL\/OPEN\/ET\/(\d+)\/(\d{4})$/.exec(row.id)
 if(!id||!row.gateCycle)return null
 const later=rows.filter(other=>other.gateCycle===row.gateCycle&&other.postedDate?.iso>row.postedDate.iso)
 const [successor]=later
 if(later.length!==1||successor.id!==`GAIL/OPEN/ET/${id[1]}A/${id[2]}`
  ||!elapsedBoardDeadline(successor,rows,clock))return null
 const normalizedID=successor.id.toLowerCase()
 if(rows.some(other=>other!==successor&&other.nativeText.toLowerCase().includes(normalizedID)&&deadlineRevision.test(other.nativeText)))return null
 return {id:successor.id,postedDate:successor.postedDate,advertisedLastDate:successor.advertisedLastDate}
}

function archivedGateCandidate(row,rows,clock){
 if(!row.gateCycle)return null
 const legacy=legacyGateTitle.test(normalizeGateText(row.title))
 const reference=new RegExp(`\\bGATE[- ]${row.gateCycle}\\b`,'i')
 if(rows.some(other=>other!==row&&deadlineRevision.test(other.title??'')&&reference.test(normalizeGateText(other.title))))return null
 const gateSuccessor=closedGateSuccessor(row,rows,clock)
 if(gateSuccessor)return {...row,gateSuccessor,archiveDeadlineKind:'archived-gate'}
 if(legacy&&/^GAIL\/OPEN\/ET\/\d+A\/\d{4}$/.test(row.id)
  &&!rows.some(other=>other!==row&&other.gateCycle===row.gateCycle&&other.postedDate?.iso>=row.postedDate.iso)){
  return {...row,archiveDeadlineKind:'archived-gate'}
 }
 return null
}

function archivedGateWithCorrection(row,rows,clock){
 if(row.id!==gate2021ID||row.gateCycle!==2021||row.detailURL!==GATE_2021_ADVERTISEMENT
  ||row.links.filter(link=>deadlineRevision.test(link.text)).length!==1)return null
 const corrigendumURL=declaredPDF(row,/^Corrigendum$/i)
 const candidate=archivedGateCandidate(row,rows,clock)
 return corrigendumURL===gate2021Corrigendum&&candidate?.gateSuccessor?{...candidate,corrigendumURL}:null
}

function unnumberedArchiveCandidate(row,rows){
 const format=unnumberedRecruitments.get(row.title)
 if(!format||row.id!==null||row.links.length!==1||row.links[0].url!==format.url
  ||!/^Brief Advertisement PDF(?: \([^)]*\))?$/i.test(row.links[0].text))return null
 if(rows.some(other=>other!==row&&(other.title===row.title||other.links.some(link=>link.url===format.url))))return null
 return {...row,detailURL:format.url,archiveDeadlineKind:'unnumbered-recruitment'}
}

function archiveCandidate(row,older,rows,clock){
 if(!row.title||row.advertisedLastDate||deadlineRevision.test(row.title))return []
 if(!row.id){
  const unnumbered=unnumberedArchiveCandidate(row,rows)
  return unnumbered?[unnumbered]:[]
 }
 const id=row.id.toLowerCase()
 if(rows.some(other=>other!==row&&other.nativeText.toLowerCase().includes(id)&&deadlineRevision.test(other.nativeText)))return []
 const copies=rows.filter(other=>other!==row&&other.id?.toLowerCase()===id)
 if(row.links.some(link=>deadlineRevision.test(link.text))){
  const gate=!copies.length&&archivedGateWithCorrection(row,rows,clock)
  return gate?[gate]:[]
 }
 if(bengaluruConsultantID.test(row.id)&&consultantNoticeTitle.test(row.title)&&!copies.length){
  const detailURL=declaredPDF(row,/^Detailed Advertisement English Bengaluru(?: \([^)]*\))?$/i)
  const translationURL=declaredPDF(row,/^Detailed Advertisement Hindi Bengaluru$/i)
  return detailURL&&translationURL? [{...row,detailURL,translationURL,archiveDeadlineKind:'medical-consultant-walk-in'}]:[]
 }
 if(!row.detailURL?.endsWith('.pdf'))return []
 if(vijaipurApplicationID.test(row.id)){
  const [copy]=copies
  const form=applicationForm(row)
  if(copies.length!==1||!older.includes(copy)||copy.detailURL||copy.advertisedLastDate
   ||noticeTitle(copy.title)!==noticeTitle(row.title)||!form||applicationForm(copy)!==form
   ||copy.postedDate.iso<=row.postedDate.iso
   ||copy.links.length!==3||!['English Newspaper','Hindi Newspaper'].every(label=>copy.links.some(link=>link.text===label)))return []
  return [{...row,archiveCopy:{postedDate:copy.postedDate,nativeText:copy.nativeText,links:copy.links}}]
 }
 const recruitment=archivedRecruitments.get(row.title)
 if(recruitment?.id.test(row.id)&&copies.every(copy=>copy.nonVacancy)){
  return [{...row,archiveDeadlineKind:'online-recruitment',archivePdfPageLimit:recruitment.pages}]
 }
 if(copies.length)return []
 const gate=archivedGateCandidate(row,rows,clock)
 if(gate)return [gate]
 if(pesbDirectorTitles.has(row.title)&&/^\d+\/\d{4}$/.test(row.id))return [{...row,archiveDeadlineKind:'pesb-recruitment'}]
 if(gandharFactoryID.test(row.id)&&[gandharFactoryTitle,gandharFactoryTitle+' AT GAIL GANDHAR'].includes(row.title)){
  return [{...row,archiveDeadlineKind:'gandhar-medical'}]
 }
 if(pataMedicalID.test(row.id)&&pataTitles.has(row.title))return [{...row,archiveDeadlineKind:'pata-medical'}]
 if(mansharampuraMedicalID.test(row.id)&&row.title===mansharampuraTitle&&row.links.length===1&&row.detailURL===MANSHARAMPURA_NOTICE){
  return [{...row,archiveDeadlineKind:'mansharampura-medical'}]
 }
 if(consultantNoticeTitle.test(row.title)&&consultantFormat(row))return [{...row,archiveDeadlineKind:'medical-consultant-walk-in'}]
 return regionalMedicalID.test(row.id)||kolkataMedicalID.test(row.id)||ranchiAuthorityID.test(row.id)?[row]:[]
}

function elapsedBoardDeadline(row,rows,clock){
 const {id,title,postedDate,advertisedLastDate}=row
 if(!id||missingRequisition.test(id)||!title||!advertisedLastDate||advertisedLastDate.iso<postedDate.iso)return null
 const localDeadlineDayEndedAt=nextIndiaDay(advertisedLastDate)
 if(Date.parse(localDeadlineDayEndedAt)>clock||deadlineRevision.test(title)||row.links.some(link=>deadlineRevision.test(link.text)))return null
 const normalizedID=id.toLowerCase()
 if(rows.some(other=>other!==row&&other.id?.toLowerCase()===normalizedID))return null
 return {id,title,postedDate,advertisedLastDate,localDeadlineDayEndedAt,timezone:'Asia/Kolkata'}
}

function shouldReviewOlderNotice(row,rows,clock){
 if(row.advertisedLastDate)return Date.parse(nextIndiaDay(row.advertisedLastDate))>clock
 const localYear=new Date(clock+indiaOffsetMinutes*60000).getUTCFullYear()
 if(!row.gateCycle||row.gateCycle<localYear)return false
 // The first GATE announcement can precede registration by months. A later
 // card in the same cycle with its own closing day supersedes that schedule.
 return !rows.some(later=>later.gateCycle===row.gateCycle&&later.advertisedLastDate&&
  later.postedDate?.iso>row.postedDate.iso&&Date.parse(later.postedDate.iso)<=clock)
}

export function readBoard(html,clock){
 ensure(typeof html==='string'&&/<title>\s*GAIL India Limited\s*<\/title>/i.test(html),'Official GAIL board identity changed')
 const starts=[...html.matchAll(/const careerData\s*=\s*\{\s*current\s*:\s*`/g)]
 ensure(starts.length===1,'Missing/ambiguous current notice data')
 const start=starts[0].index+starts[0][0].length,end=html.indexOf('`',start),literal=html.slice(start,end)
 ensure(end>start&&!literal.includes('${')&&!literal.includes('\\`'),'Current notice HTML literal interpolated or incomplete')
 ensure(/^`\s*,/.test(html.slice(end)),'Current notice literal termination changed')
 const d=document(literal),cards=d.nodes(n=>d.hasClass(n,'vacancy-card'))
 ensure(!d.nodes(n=>n.tag==='a'&&(n.attrs.rel||'').split(/\s+/).includes('next')
  ||['nav','li'].includes(n.tag)&&/(?:^|\s)(?:pagination|pager|pager__item)(?:\s|$)/.test(n.attrs.class||'')).length,'New native notice pagination controls are unqualified')
 ensure(cards.length>0&&cards.length<=1000,'Missing/excessive notice cards')
 const now=Date.parse(clock),cutoff=now-now%86400000-30*86400000,rows=[],recent=[],older=[]
 let unknown=0,future=0,nonVacancy=0
 for(const card of cards){
  const text=d.text(card),titles=d.nodes(n=>n.tag==='h3',card).map(n=>d.text(n)),post=/\bPost Date:\s*(\d{2}[.\/-]\d{2}[.\/-]\d{4})\b/i.exec(text)
  const lastDates=[...text.matchAll(/\bLast Date:\s*(\d{2}[.\/-]\d{2}[.\/-]\d{4})\b/gi)]
  let posted=null,advertisedLastDate=null
  try{posted=date(post?.[1])}catch{}
  try{if(lastDates.length===1)advertisedLastDate=date(lastDates[0][1])}catch{}
  const ids=d.nodes(n=>n.tag==='p',card).map(n=>d.text(n)).filter(t=>/^ADVERTISEMENT NO\s*\.?\s*:/i.test(t)).map(t=>t.replace(/^ADVERTISEMENT NO\s*\.?\s*:\s*/i,'').trim())
  const links=d.nodes(n=>n.tag==='a'&&n.attrs.href,card).map(a=>({text:d.text(a),url:new URL(a.attrs.href,BOARD).href}))
  const detail=links.filter(l=>/^Detailed Advertisement(?: in English| PDF(?:\s*\(.*\))?)?$/i.test(l.text))
  const administrative=!posted&&titles.length===1&&(/^(?:ADMIT CARD\b|Syllabus\b)/i.test(titles[0])
   ||/^Advt\.\s*no\./i.test(titles[0])&&/\(Exam Date\s*-/.test(titles[0])&&/Mock Test Link/.test(text))
  const id=ids.length===1?ids[0]:null,title=titles.length===1?titles[0]:null
  const row={id,title,postedDate:posted,advertisedLastDate,gateCycle:gateCycle(title,id),detailURL:detail.length===1?detail[0].url:null,links,nativeCardHTML:d.outer(card),nativeText:text,nonVacancy:administrative}
  rows.push(row)
  if(administrative){nonVacancy++;continue}
  if(!posted){unknown++;continue}
  if(Date.parse(posted.iso)>now){future++;continue}
  if(Date.parse(posted.iso)<cutoff){older.push(row);continue}
  recent.push(row)
 }
 ensure(recent.length<=8,'Fresh notice scope exceeds bounded parser budget')
 const olderCandidates=older.filter(row=>shouldReviewOlderNotice(row,rows,now)),candidates=[...recent,...olderCandidates]
 const elapsedBoardDeadlines=older.map(row=>elapsedBoardDeadline(row,rows,now)).filter(Boolean)
 ensure(candidates.length<=10,'Recent and scheduled notices exceed the public document budget')
 ensure(new Set(candidates.map(r=>r.id)).size===candidates.length,'Duplicate/ambiguous current notice IDs')
 let archiveBudget=MAX_NOTICE_READS-2-candidates.length
 const archivedNoticeCandidates=[]
 for(const row of older){
  const candidate=archiveDeadlineCandidate(row,rows,now)??archiveCandidate(row,older,rows,now)[0]
  if(!candidate)continue
  const reads=candidate.corrigendumURL||candidate.translationURL?2:1
  if(reads>archiveBudget)continue
  archivedNoticeCandidates.push(candidate)
  archiveBudget-=reads
 }
 return{rows,recent,candidates,archivedNoticeCandidates,elapsedBoardDeadlines,nativeNoticeInventory:{observedNoticeCards:cards.length,
  ageExcludedNoticeCards:older.length-olderCandidates.length-elapsedBoardDeadlines.length,nonVacancyNoticeCards:nonVacancy,
  unknownPostingDateNoticeCards:unknown,futurePostingDateNoticeCards:future,recentNoticeCards:recent.length,
  olderApplicationNoticeCards:olderCandidates.length,olderElapsedBoardDeadlineNoticeCards:elapsedBoardDeadlines.length,
  unit:'advertisement-notice-cards;not job or vacancy totals'},
  fingerprint:JSON.stringify(rows.map(r=>[r.id,r.title,r.postedDate,r.links,r.nativeText]))}
}

const writtenDay=String.raw`(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z]+)\s*,?\s+(\d{4})`
const toWrittenDay=([day,month,year])=>{
 const index=monthNames.findIndex(value=>value.toLowerCase()===month?.toLowerCase())+1
 return index?date(`${day.padStart(2,'0')}.${String(index).padStart(2,'0')}.${year}`):null
}

function gateWindow(footer,cycle,row){
 const headings=[...footer.matchAll(/\b\d+\. IMPORTANT DATES\b/gi)]
 ensure(headings.length===1,'GATE notice lacks a unique application schedule')
 const section=footer.slice(headings[0].index+headings[0][0].length)
 const localTime=String.raw`([01]\d|2[0-3])([0-5]\d)`
 const schedule=new RegExp(
  String.raw`^ 1 Opening of (?:GAIL website|portal on GAIL[’']s website) for online submission of application by candidates `+
  String.raw`indicating GATE-${cycle} Registration Number ${writtenDay} \(${localTime} Hrs onwards\) `+
  String.raw`2 Last date for submission of online application in GAIL by candidates ${writtenDay} \(Till ${localTime} Hrs\)`,
  'i',
 ).exec(section)
 ensure(schedule,'GATE application schedule or registration cycle changed')
 const opens=toWrittenDay(schedule.slice(1,4)),closes=toWrittenDay(schedule.slice(6,9))
 ensure(opens&&closes&&Number(schedule[3])===cycle&&Number(schedule[8])===cycle,'Invalid GATE application calendar')
 ensure(!row.advertisedLastDate||row.advertisedLastDate.iso===closes.iso,'Board and GATE advertisement deadlines disagree')
 const timestamp=(day,hours,minutes)=>new Date(Date.parse(day.iso)+(Number(hours)*60+Number(minutes)-indiaOffsetMinutes)*60000).toISOString()
 const opensAt=timestamp(opens,schedule[4],schedule[5]),closesAt=timestamp(closes,schedule[9],schedule[10])
 ensure(row.postedDate?.iso<=opensAt&&opensAt<closesAt,'Invalid GATE posting and application chronology')
 return {opensAt,closesAt,timezone:'Asia/Kolkata'}
}

function gateDisciplines(first,advance){
 const heading=/\bTable-I\s+(?=Sl\.\s*No\.)/i.exec(first)
 ensure(heading,'GATE notice is missing the discipline table')
 const table=first.slice(heading.index+heading[0].length)
 const rowPattern=advance?/\b(\d+) Executive Trainee \(([A-Za-z][A-Za-z &]+)\)/g
  :/\b(\d+) Post Name: Executive Trainee \(([A-Za-z][A-Za-z &]+)\)/g
 const rows=[...table.matchAll(rowPattern)]
 const disciplines=rows.map((row,index)=>{
  ensure(Number(row[1])===index+1,'GATE discipline rows are not sequential')
  const details=table.slice(row.index+row[0].length,rows[index+1]?.index)
  if(advance){
   const minimumQualification=/^ (Bachelor Degree in Engineering\b.*?) Category [A-Z]\s*:/i.exec(details)?.[1]
   ensure(minimumQualification,'A GATE advance discipline lacks its published qualification')
   return {discipline:row[2],minimumQualification,nativeVacancyCount:null}
  }
  const counts=/^ Grade: E-?2 Pay Scale: ₹ [\d,]+-[\d,]+\/- ((?:\d+ ){5}\d+) Category [A-Z]\s*:/.exec(details)?.[1].split(' ').map(Number)
  ensure(counts&&counts[5]>0&&counts.slice(0,5).reduce((sum,n)=>sum+n,0)===counts[5],'GATE discipline vacancy row does not reconcile')
  return {discipline:row[2],nativeVacancyCount:counts[5]}
 })
 ensure(disciplines.length>0&&new Set(disciplines.map(role=>role.discipline)).size===disciplines.length,'Missing or duplicate GATE disciplines')
 if(advance)return {disciplines,nativeVacancyCount:null}
 const total=/\bTOTAL (?:\d+ ){5}(\d+) Out of the above (\d+) vacancies\b/.exec(table)
 const nativeVacancyCount=disciplines.reduce((sum,role)=>sum+role.nativeVacancyCount,0)
 ensure(total&&Number(total[1])===nativeVacancyCount&&Number(total[2])===nativeVacancyCount,'GATE notice vacancy total does not reconcile')
 return {disciplines,nativeVacancyCount}
}

export function readGateRecruitmentNotice(pdf,row,clock){
 const cycle=gateCycle(row.title,row.id)
 ensure(cycle&&Array.isArray(pdf?.pages)&&pdf.pages.length>=2&&pdf.pages.every((page,index)=>page.page===index+1&&typeof page.text==='string'
  &&norm(page.text).startsWith(`Page ${page.page} of ${pdf.pages.length} `)),'Complete GATE advertisement pages are required')
 const first=normalizeGateText(pdf.pages[0].text),footer=normalizeGateText(pdf.pages.at(-1).text)
 ensure(first.includes('GAIL (India) Limited (A Government of India Undertaking)')&&first.includes(normalizeGateText(row.title)),
  'GATE advertisement employer or headline differs from the public board')
 const signed=/\bAdvt\. No\.\s*:\s*(GAIL\/OPEN\/ET\/\d+[A-Z]?\/\d{4})\s+Date\s*:\s*[- ]*([^\n]+)$/i.exec(footer)
 const signedDate=signed&&(date(signed[2])||toWrittenDay(new RegExp('^'+writtenDay+'$','i').exec(signed[2])?.slice(1)??[]))
 ensure(signed?.[1]===row.id&&signedDate&&signedDate.iso===row.postedDate?.iso,'GATE advertisement requisition or original posting day differs')
 const advance=/\bGAIL will publish a subsequent advertisement in [A-Za-z]+ \d{4}\b/i.test(first)
 ensure(advance||first.includes(`Executive cadre by using GATE-${cycle} marks`),'GATE advertisement stage is unqualified')
 const window=gateWindow(footer,cycle,row),roles=gateDisciplines(first,advance),now=Date.parse(clock)
 const windowState=now<Date.parse(window.opensAt)?'scheduled':now<Date.parse(window.closesAt)?'open':'ended'
 const kind=windowState==='ended'?'online-application-window-ended':advance?'advance-recruitment-notice'
  :windowState==='scheduled'?'online-application-window-scheduled':'online-application-worksite-unqualified'
 return {excluded:true,id:row.id,kind,nativeFacts:{nativeRequisitionID:row.id,nativeEmployer:'GAIL (India) Limited',nativeAdvertisementURL:row.detailURL,
  nativePostedDate:row.postedDate,gateCycle:cycle,noticeStage:advance?'advance':'detailed',applicationWindow:{...window,state:windowState},
  ...roles,nativePDFPages:pdf.pages,applicationsVisited:false}}
}

export function readMedicalNotice(pdf,row,clock){
 if(regionalMedicalID.test(row.id))return readRegionalMedicalExpiry(pdf,row,clock)
 if(/^GAIL\/VIJP\/MED\/CONSUL\/\d+\/\d{4}$/.test(row.id))return readVijaipurExpiry(pdf,row,clock)
 ensure(Array.isArray(pdf?.pages)&&pdf.pages.length===2&&pdf.pages.every((p,i)=>p.page===i+1&&typeof p.text==='string'),'Complete two-page notice text missing')
 const original=pdf.pages.map(p=>p.text).join('\n'),text=norm(original)
 ensure(original.length>=2600&&original.length<=40000&&text.includes('GAIL (India) Limited')&&text.includes('KOLKATA ZONAL OFFICE'),'PDF employer/full notice conflict')
 const ids=[...new Set([...text.matchAll(/GAIL\/KOLKATA\/HR\/MEDICAL_CONSULTANT\/\d{4}\/\d+/g)].map(m=>m[0]))]
 ensure(ids.length===1&&ids[0]===row.id&&/Part Time Medical Consultant/i.test(row.title||''),'PDF/listing requisition/title conflict')
 ensure(/PART TIME MEDICAL CONSULTANT/.test(text)&&/MBBS/.test(text)&&/one-year post internship/.test(text)&&/Number of Vacancies/.test(text),'Missing authored qualification/vacancy content')
 const vacancies=[...text.matchAll(/\b(0?[1-9]\d*)\s+Walk-in\s+Interview\b/g)]
 ensure(vacancies.length===1,'Ambiguous native vacancy table')
 ensure(text.includes('Camac Street,Kolkata-')&&text.includes('Place of Services to be rendered')&&text.includes('Kolkata-700016'),'Job-specific Kolkata workplace missing')
 const workplace=/Place of Services to be rendered\s*:\s*(.*?)\s*Candidates for the Post/.exec(text)?.[1]
 const workplacePostcodes=[...(workplace??'').matchAll(/\bKolkata-\s*(\d{6})\b/g)]
 ensure(workplace&&/^About 08 months at GAIL Kolkata Zonal Office at /.test(workplace)
  &&workplacePostcodes.length===3&&workplacePostcodes.every(m=>m[1].startsWith('700')),'Advertised service workplace conflicts with Kolkata role scope')
 const day=date(/\b1\.\s*Date\s+(\d{2}\.\d{2}\.\d{4})\b/.exec(text)?.[1])
 const window=/Reporting Time\s+(\d{2}):(\d{2}) Hrs\. to (\d{2}):(\d{2}) Hrs\./.exec(text)
 ensure(day&&window,'Missing native walk-in date/reporting window')
 const numbers=window.slice(1).map(Number),[sh,sm,eh,em]=numbers
 ensure(sh<24&&eh<24&&sm<60&&em<60&&eh*60+em>sh*60+sm,'Invalid reporting window')
 const end=new Date(Date.parse(day.iso)+(eh*60+em-330)*60000).toISOString()
 ensure(row.postedDate&&Date.parse(row.postedDate.iso)<=Date.parse(end),'Posting/reporting chronology conflict')
 const facts={nativePostedDate:row.postedDate,postingClockOwner:'official native notice card Post Date',firstEverPublication:null,nativePDFPages:pdf.pages,
  nativeReportingWindow:window[0].replace(/^Reporting Time\s+/,''),nativeWalkInDate:day,reportingTimezoneDerivedFromVenue:'Asia/Kolkata',nativeClosingDate:null,
  expiryDerivation:'End of explicit walk-in reporting window;Kolkata local time converted atUTC+05:30',derivedWalkInReportingEndsAt:end,
  nativeVacancyCount:Number(vacancies[0][1]),nativeApplicationURL:null,nativeApplicationFormURL:row.links.find(l=>/^Application Form$/i.test(l.text))?.url??null,
  nativeRequisitionID:row.id,nativeEmployer:'GAIL (India) Limited',nativeJobWorkplaceSection:workplace,
  jobCountryDerivation:'Job-specific Place of Services section names Kolkata offices and their Indian postal addresses;not inferred from employer header or interview venue',applicationsVisited:false}
 if(Date.parse(clock)>Date.parse(end))return{excluded:true,id:row.id,kind:'walk-in-reporting-ended',nativeFacts:facts}
 return{source:SOURCE,company:COMPANY,title:'Part Time Medical Consultant',jobId:row.id,requisitionId:row.id,country:'India',city:'Kolkata',state:'West Bengal',location:'Kolkata, India',
  sourceUrl:row.detailURL,link:row.detailURL,applyUrl:null,nativeApplicationURL:null,jobDescription:original,postingDate:row.postedDate.iso,postedAt:row.postedDate.iso,closingDate:end,
  employmentType:'Part Time',nativeFacts:facts,sourceDetailComplete:true,sourceListingComplete:false,scrapedAt:clock}
}

function readRegionalMedicalExpiry(pdf,row,clock){
 ensure(pdf?.pages?.length===4&&pdf.pages.every((page,index)=>page.page===index+1&&typeof page.text==='string'&&norm(page.text)),
  'Complete regional walk-in notice text missing')
 const first=norm(pdf.pages[0].text),text=norm(pdf.pages.map(page=>page.text).join(' '))
 const ids=[...new Set([...text.matchAll(/\bGAIL\/(?:BHOPAL|KCS|VIJP)\/MED\/PART CONSL\/\d+\/\d{4}\b/gi)].map(match=>match[0].toUpperCase()))]
 ensure(ids.length===1&&ids[0]===row.id.toUpperCase()&&/GAIL \(INDIA\) LIMITED/i.test(first)
  &&/ENGAGEMENT OF (?:MEDICAL CONSULTANTS?|AUTHORISED MEDICAL ATTENDANT)/i.test(first)
  &&/MEDICAL (?:CONSULTANTS?|ATTENDANT)/i.test(row.title),'Regional walk-in employer, requisition or role differs')

 const summary=[...text.matchAll(/8\.9 IMPORTANT DATES # Activity Date 1 Date of Walk-In Interview (\d{2}\s*\.\d{2}\.\d{4})(?: \([A-Za-z]+\))? 9\. IMPORTANT INSTRUCTIONS/gi)]
 const table=[...text.matchAll(/# DATE VENUE REPORTING TIME 1 (\d{2}\s*\.\d{2}\.\d{4})(?: \([A-Za-z]+\))? (.{20,500}?) ((?:[01]\d|2[0-3]):[0-5]\d) Hrs(?:\s*[-–—]\s*((?:[01]\d|2[0-3]):[0-5]\d) Hrs)? 7\.3 Candidates/gi)]
 ensure(summary.length===1&&table.length===1,'Regional walk-in schedule is missing or ambiguous')
 const [,tableDate,venue,start,end]=table[0]
 const day=date(summary[0][1].replace(/\s/g,''))
 const venueByRegion={BHOPAL:/GAIL Bhopal Zonal Office.*Madhya Pradesh.*462026/i,
  KCS:/GAIL Kailaras Compressor Station.*Madhya Pradesh.*476224/i,
  VIJP:/GAIL Hospital, Vijaipur.*Madhya Pradesh.*473\s*112/i}
 const region=regionalMedicalID.exec(row.id)[1].toUpperCase()
 ensure(day&&day.iso===date(tableDate.replace(/\s/g,''))?.iso&&row.postedDate?.iso<=day.iso
  &&venueByRegion[region].test(venue)&&!/[0-9]{2}\s*\.[0-9]{2}\.[0-9]{4}/.test(venue)
  &&(!end||start<end),'Regional walk-in schedule or venue does not reconcile')
 ensure(Date.parse(clock)>=Date.parse(nextIndiaDay(day)),
  'Regional walk-in notice is still current; full role details are unqualified')
 return{excluded:true,id:row.id,kind:'walk-in-day-ended',nativeFacts:{nativeRequisitionID:row.id,nativeEmployer:'GAIL (India) Limited',
  nativePostedDate:row.postedDate,nativeWalkInDate:day,nativeReportingTime:start,nativeReportingEndTime:end??null,
  nativeReportingVenue:venue,reportingTimezone:'Asia/Kolkata',nativeClosingDate:null,nativePDFPages:pdf.pages,applicationsVisited:false}}
}

const applicationForm=row=>row.links.find(link=>/^Application Form$/i.test(link.text))?.url??null

function archiveText(pdf,...pageCounts){
 ensure(pageCounts.includes(pdf?.pages?.length)&&pdf.pages.every((page,index)=>page.page===index+1&&typeof page.text==='string'&&norm(page.text)),
  'Complete archive notice text missing')
 return norm(pdf.pages.map(page=>page.text).join(' '))
}

function readVijaipurApplicationDeadline(pdf,row,clock){
 const text=archiveText(pdf,7)
 const identities=[...text.matchAll(/\bADVT:\s*(GAIL\/VIJP\/MED\/CONSUL\/\d{4})\b/g)]
 ensure(row.archiveCopy&&identities.length===1&&identities[0][1]===row.id
  &&/GAIL \(INDIA\) LIMITED.*VIJAIPUR/i.test(text)&&/ENGAGEMENT OF MEDICAL CONSULTANTS\s*-\s*FULL TIME SHIFT DUTY MEDICAL OFFICERS \(SDMO\)/i.test(text)
  &&/FULL TIME SHIFT DUTY MEDICAL OFFICERS \(SDMO\)/i.test(row.title),'Vijaipur notice identity or newspaper association differs')
 const instruction=[...text.matchAll(/\bThe last date for receipt of application is ([01]\d|2[0-3])([0-5]\d) hrs on ([A-Za-z]+) (\d{1,2}), (\d{4})\b/gi)]
 const schedule=[...text.matchAll(/10\.15 IMPORTANT DATES # Activity Date 1 Last date for forwarding of application by candidates to e-\s*mail-\s*\S+ ([A-Za-z]+) (\d{1,2}), (\d{4}) \(([01]\d|2[0-3])\.([0-5]\d) hrs\.\) 10\.16\b/gi)]
 ensure(instruction.length===1&&schedule.length===1,'Vijaipur application deadline missing or ambiguous')
 const [,hours,minutes,month,day,year]=instruction[0]
 const [,tableMonth,tableDay,tableYear,tableHours,tableMinutes]=schedule[0]
 const calendarDay=toWrittenDay([day,month,year]),tableDate=toWrittenDay([tableDay,tableMonth,tableYear])
 ensure(calendarDay&&calendarDay.iso===tableDate?.iso&&hours===tableHours&&minutes===tableMinutes
  &&row.archiveCopy.postedDate.iso<=calendarDay.iso,'Vijaipur application dates do not reconcile')
 const closesAt=new Date(Date.parse(calendarDay.iso)+(Number(hours)*60+Number(minutes)-indiaOffsetMinutes)*60000).toISOString()
 ensure(Date.parse(clock)>=Date.parse(closesAt),'Vijaipur application window is still current')
 return{excluded:true,id:row.id,kind:'email-application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,newspaperNotice:row.archiveCopy,
  applicationWindow:{closesAt,state:'ended',timezone:'Asia/Kolkata'},nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readRanchiAuthorityExpiry(pdf,row,clock){
 const text=archiveText(pdf,2)
 const identity=[...text.matchAll(/\bAdvt\. No:\s*(GAIL\/CA\/Jharkhand\/Temporary Tenure\/\s*\d{4})\b/gi)]
 ensure(identity.length===1&&identity[0][1]===row.id&&/^GAIL \(India\) Limited \(A Government of India Undertaking\)/.test(text)
  &&/WALK-IN INTERVIEW FOR COMPETENT AUTHORITY ON TEMPORARY TENURE BASIS/.test(text)
  &&/Competent Authority \(Temporary Tenure\)/i.test(row.title),'Ranchi competent authority notice identity differs')
 const table=[...text.matchAll(/\bParticulars Details 1 Date (\d{2}\.\d{2}\.\d{4}) 2 Day (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) 3 Reporting Time ((?:[01]\d|2[0-3])[0-5]\d) Hrs\. 4 Place of reporting (.{55,420}?) TERMS OF ENGAGEMENT OF COMPETENT AUTHORITY/gi)]
 const repeat=[...text.matchAll(/\bduring Walk-in Interview on (\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(table.length===1&&repeat.length===1&&table[0][1]===repeat[0][1]
  &&/GAIL\s*\(India\) Limited.*Ranchi, Jharkhand\s*-\s*835303/i.test(table[0][3]),'Ranchi reporting schedule or venue does not reconcile')
 const day=date(table[0][1])
 ensure(day&&row.postedDate.iso<=day.iso&&Date.parse(clock)>=Date.parse(nextIndiaDay(day)),
  'Ranchi competent authority interview is still current or has an invalid reporting date')
 return{excluded:true,id:row.id,kind:'walk-in-day-ended',nativeFacts:{nativeEmployer:'GAIL (India) Limited',nativeRoleTitle:'Competent Authority',
  nativeRequisitionID:row.id,nativePostedDate:row.postedDate,nativeWalkInDate:day,nativeReportingTime:table[0][2],
  nativeReportingVenue:table[0][3],reportingTimezone:'Asia/Kolkata',nativePDFPages:pdf.pages,applicationsVisited:false}}
}

const applicationInstant=(day,hour,minute)=>new Date(Date.parse(day.iso)+(Number(hour)*60+Number(minute)-indiaOffsetMinutes)*60000).toISOString()

function archiveDayWindow(day,row,clock){
 ensure(day&&row.postedDate.iso<=day.iso,'Invalid archived application deadline day')
 const localDeadlineDayEndedAt=nextIndiaDay(day)
 ensure(Date.parse(clock)>=Date.parse(localDeadlineDayEndedAt),'Archived application day is still current')
 return {deadlineDay:day,closesAt:null,localDeadlineDayEndedAt,state:'ended',timezone:'Asia/Kolkata'}
}

function archivedApplicationWindow(row,clock,schedule){
 ensure(schedule.length===1,'Archived application schedule is missing or ambiguous')
 const [,opening,startHour,startMinute,closing,endHour,endMinute]=schedule[0]
 const opens=date(opening),closes=date(closing)
 ensure(opens&&closes&&opens.iso===row.postedDate.iso&&(!row.advertisedLastDate||closes.iso===row.advertisedLastDate.iso),
  'Archived application days do not match the notice card')
 const opensAt=applicationInstant(opens,startHour,startMinute),closesAt=applicationInstant(closes,endHour,endMinute)
 ensure(opensAt<closesAt&&Date.parse(clock)>=Date.parse(closesAt),'Archived application window is still current or invalid')
 return {opensAt,closesAt,state:'ended',timezone:'Asia/Kolkata'}
}

function readOnlineRecruitmentDeadline(pdf,row,clock){
 const format=archivedRecruitments.get(row.title)
 ensure(format?.id.test(row.id),'Unsupported online recruitment notice')
 const text=archiveText(pdf,format.pages)
 const first=norm(pdf.pages[0].text).replace(/\s*\/\s*/g,'/')
 const identities=[...text.matchAll(/\bADVT\.?(?:\s+No\.?)?\s*:\s*(GAIL\/OPEN\/(?:SRD|MISC|MED)\/\d+\/\d{4})\b/gi)]
 ensure(identities.length===1&&identities[0][1]===row.id
  &&/GAIL \(INDIA\) LIMITED/.test(first)&&first.includes(format.heading??row.title),
  'The online recruitment PDF does not establish the board requisition and title')
 const headings=[...text.matchAll(/\b(?:\d+\.)*\d+\.? IMPORTANT DATES\b/gi)]
 ensure(headings.length===1,'The online recruitment schedule is missing or ambiguous')
 const section=text.slice(headings[0].index+headings[0][0].length)
 const day=String.raw`(\d{2}\.\d{2}\.\d{4})`
 const time=String.raw`([01]\d|2[0-3])\.?([0-5]\d) hrs\.`
 const schedule=new RegExp(
  String.raw`^ (?:Sl\. No\.|#) Activity Date 1 Commencement of On-Line registration of application by candidates ${day} `+
  String.raw`\((?:from )?${time}(?: onwards)?\)(?: onwards)? `+
  String.raw`2 Last date for on-line registration (?:and|&) submission of application by candidates ${day} `+
  String.raw`\((?:upto|till) ${time}\)(?= (?:Admit card for written test\b|\d+\. IMPORTANT\b))`,'i',
 ).exec(section)
 const applicationWindow=archivedApplicationWindow(row,clock,schedule?[schedule]:[])
 return {excluded:true,id:row.id,kind:'online-application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativeRoleTitle:row.title,nativeEmployer:'GAIL (India) Limited',nativeRecruitmentType:format.category,
  nativePostedDate:row.postedDate,nativeAdvertisementURL:row.detailURL,applicationWindow,nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readUnnumberedDeadline(pdf,row,clock){
 const format=unnumberedRecruitments.get(row.title)
 ensure(row.id===null&&format&&format.url===row.detailURL,'Unqualified unnumbered GAIL notice')
 const text=archiveText(pdf,format.pages),first=norm(pdf.pages[0].text)
 const nativeFacts={nativeRequisitionID:null,nativeBoardTitle:row.title,nativeRoleTitle:format.roleTitle,
  nativeEmployer:'GAIL (India) Limited',nativeRecruitmentType:format.category,nativePostedDate:row.postedDate,
  nativeAdvertisementURL:row.detailURL,nativePDFPages:pdf.pages,applicationsVisited:false}
 if(format.category==='medical'){
  ensure(/^GAIL \(INDIA\) LIMITED\b/.test(first)&&first.includes(format.roleTitle)
   &&/LPG Booster station at G\. Konduru, Vijayawada, Krishna District/i.test(first),'G. Konduru notice identity or venue differs')
  const schedules=[...text.matchAll(/\bwalk-in for interview to be held at (GAIL \(India\) Limited, LPG Booster Station, G\.? Konduru, Vijayawada, Krishna Dist\.), from ([01]\d|2[0-3])([0-5]\d) hrs to ([01]\d|2[0-3])([0-5]\d) hrs on (\d{2}\.\d{2}\.\d{4})\b/gi)]
  ensure(schedules.length===1,'G. Konduru walk-in schedule is missing or ambiguous')
  const [,venue,startHour,startMinute,endHour,endMinute,rawDay]=schedules[0]
  const day=date(rawDay)
  ensure(day&&row.postedDate.iso<=day.iso,'G. Konduru walk-in day does not reconcile')
  const startsAt=applicationInstant(day,startHour,startMinute),endsAt=applicationInstant(day,endHour,endMinute)
  ensure(startsAt<endsAt&&Date.parse(clock)>=Date.parse(endsAt),'G. Konduru reporting is still current or invalid')
  return {excluded:true,id:row.detailURL,kind:'walk-in-reporting-ended',nativeFacts:{...nativeFacts,
   nativeWalkInDate:day,nativeReportingTime:startHour+':'+startMinute,nativeReportingEndsAt:endsAt,nativeReportingVenue:venue,
   reportingTimezone:'Asia/Kolkata'}}
 }
 ensure(/^GAIL \([Il]ndia\) Limited A Government of [Il]ndia enterprise Requirement of Retired Revenue Personnel \(Amended Advertisement\)/.test(first)
  &&/GAIL \([Il]ndia\) Limited, Vijaipur: 473112, District: Guna, Madhya Pradesh/i.test(first),
  'The Vijaipur revenue personnel notice identity or location differs')
 const deadlines=[...text.matchAll(/\bso as to reach on or before (\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(deadlines.length===1,'The Vijaipur revenue application deadline is missing or ambiguous')
 const applicationWindow=archiveDayWindow(date(deadlines[0][1]),row,clock)
 return {excluded:true,id:row.detailURL,kind:'application-window-ended',nativeFacts:{...nativeFacts,applicationWindow}}
}

function readGandharApplicationDeadline(pdf,row,clock){
 const text=archiveText(pdf,5,6),first=norm(pdf.pages[0].text)
 const ids=[...new Set([...text.matchAll(/Advertisement No\s*:\s*(GAIL\/GDR\/OPEN\/HR\/MED\/\d{4})\b/gi)].map(match=>match[1]))]
 ensure(ids.length===1&&(missingRequisition.test(row.id)||ids[0]===row.id)&&/GAIL \(India\) Limited.*GAS PROCESSING UNIT, GANDHAR/i.test(first)
  &&first.includes(gandharFactoryTitle),'The Gandhar factory notice identity differs')
 const schedule=[...text.matchAll(/8\.14 IMPORTANT DATES # Activity Date 1 Commencement of forwarding of application by candidates (\d{2}\.\d{2}\.\d{4}) \(([01]\d|2[0-3])\.([0-5]\d) hrs\.\) 2 Last date for forwarding of application by candidates (\d{2}\.\d{2}\.\d{4}) \(([01]\d|2[0-3])\.([0-5]\d) hrs\.\) 9\. IMPORTANT INSTRUCTIONS/gi)]
 const applicationWindow=archivedApplicationWindow(row,clock,schedule)
 return {excluded:true,id:ids[0],kind:'application-window-ended',nativeFacts:{nativeRequisitionID:ids[0],
  nativeRoleTitle:'Full Time Factory Medical Officer',nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,
  nativeAdvertisementURL:row.detailURL,applicationWindow,nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readPataApplicationDeadline(pdf,row,clock){
 const text=archiveText(pdf,3,4,5),first=norm(pdf.pages[0].text)
 ensure(/GAIL \(India\) Limited \(A Government of India Undertaking\)/i.test(first)
  &&pataTitles.has(row.title)&&first.includes(`Advt. No. ${row.id} ${row.title}`)
  &&/GAIL \(India\) Limited, Pata, (?:Dist\.|District).{0,12}Auraiya, Uttar Pradesh, PIN 206241/i.test(text),
  'The Pata medical notice requisition or worksite differs')
 const receipt=String.raw`\bDuly Completed application form along with (?:the )?above documents must reach the above address (?:latest )?by\s*`
 const deadlines=[...text.matchAll(new RegExp(receipt+String.raw`([01]\d|2[0-3]):([0-5]\d) Hrs(?:, | of )(\d{2}\.\d{2}\.\d{4})\b`,'gi'))]
 const days=[...text.matchAll(new RegExp(receipt+writtenDay+String.raw`\b`,'gi'))]
 ensure(deadlines.length+days.length===1,'Pata application deadline is missing or ambiguous')
 const applicationWindow=days.length?archiveDayWindow(toWrittenDay(days[0].slice(1,4)),row,clock)
  :readPataTimedWindow(deadlines[0],text,row,clock)
 return {excluded:true,id:row.id,kind:'application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativeRoleTitle:pataTitles.get(row.title),nativeEmployer:'GAIL (India) Limited',
  nativePostedDate:row.postedDate,nativeAdvertisementURL:row.detailURL,
  applicationWindow,nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readPataTimedWindow(deadline,text,row,clock){
 const [,hours,minutes,rawDay]=deadline,day=date(rawDay)
 const submissionDates=[...text.matchAll(/\blatest by\s*([01]\d|2[0-3]):([0-5]\d) Hrs(?:, | of )(\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(submissionDates.every(match=>match[1]===hours&&match[2]===minutes&&match[3]===rawDay),
  'Pata application instructions and deadline disagree')
 ensure(day&&row.postedDate.iso<=day.iso,'Pata application deadline precedes the posting day')
 const closesAt=applicationInstant(day,hours,minutes)
 ensure(Date.parse(clock)>=Date.parse(closesAt),'Pata application window is still current')
 return {closesAt,state:'ended',timezone:'Asia/Kolkata'}
}

function readMansharampuraDeadline(pdf,row,clock){
 const text=archiveText(pdf,6),first=norm(pdf.pages[0].text)
 ensure(/^Page 1 of 6 GAIL \(India\) Limited\b/.test(first)&&first.includes('Subject: - '+mansharampuraTitle)
  &&/GAIL \(India\) Limited, Mansharampura \(Jaipur\) is looking for/i.test(first)
  &&/Post: - Niwaru \(Jhotwara\), Jaipur\s*-\s*302012 \(Rajasthan\)/i.test(text),
  'The declared Mansharampura notice lacks the published employer or worksite')
 const datesOn=body=>[...body.matchAll(new RegExp('Last date for receipt of Duly Filled application is '+writtenDay+String.raw`\b`,'gi'))]
 const firstDates=datesOn(first),applicationDates=datesOn(norm(pdf.pages[4].text)),allDates=datesOn(text)
 ensure(firstDates.length===1&&applicationDates.length===1&&allDates.length===2,'Mansharampura application dates are missing or ambiguous')
 const day=toWrittenDay(firstDates[0].slice(1,4)),applicationDay=toWrittenDay(applicationDates[0].slice(1,4))
 ensure(day&&day.iso===applicationDay?.iso,'Mansharampura application dates disagree')
 return {excluded:true,id:row.id,kind:'application-window-ended',nativeFacts:{nativeRequisitionID:null,
  nativeBoardNoticeID:row.id,nativeRoleTitle:'Medical Consultant',nativeEmployer:'GAIL (India) Limited',
  nativePostedDate:row.postedDate,nativeAdvertisementURL:row.detailURL,applicationWindow:archiveDayWindow(day,row,clock),
  nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function medicalReportingTable(first,text){
 const entries=[...first.matchAll(/\bParticulars Details 1\.? Date (\d{2}\.\d{2}\.\d{4}) 2\.? Day (\w+) 3\.? Reporting Time ([01]\d|2[0-3]):?([0-5]\d) Hrs\.(?: to ([01]\d|2[0-3]):([0-5]\d) Hrs\.)? 4\.? Place of reporting (GAIL \(India\) Limited.{15,220}?\b\d{6})\b/gi)]
 const repeats=[...text.matchAll(/\bduring Walk-in Interview on (\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(entries.length===1&&repeats.length===1&&entries[0][1]===repeats[0][1],
  'Medical reporting table and interview date do not reconcile')
 const [,rawDay,weekday,hour,minute,endHour,endMinute,venue]=entries[0]
 return {rawDay,weekday,hour,minute,endHour,endMinute,venue}
}

function medicalInterviewInstructions(first,text){
 const entries=[...first.matchAll(/\bWalk-In-Interview shall be organized on (\d{2}\.\d{2}\.\d{4}) for the Post of Part[ -]Time MEDICAL CONSULTANT at ((?:GAIL \(India\) Ltd|GAIL, Bengaluru).{15,220}?\b\d{6})\b/gi)]
 const hours=[...text.matchAll(/\bduring Walk-in Interview on (\d{2}\.\d{2}\.\d{4}) from ([01]\d|2[0-3]):?([0-5]\d)(?: Hours)? to ([01]\d|2[0-3]):?([0-5]\d) Hours\b/gi)]
 ensure(entries.length===1&&hours.length===1&&entries[0][1]===hours[0][1],
  'Medical interview instructions and reporting dates do not reconcile')
 const [,rawDay,hour,minute,endHour,endMinute]=hours[0]
 return {rawDay,hour,minute,endHour,endMinute,venue:entries[0][2]}
}

function verifyBengaluruTranslation(translation,schedule){
 const text=archiveText(translation,2),first=norm(translation.pages[0].text)
 const hours=[...text.matchAll(/\b(\d{2}\.\d{2}\.\d{4})\s+को\s+([01]\d|2[0-3])([0-5]\d)\s+बजे\s+से\s+([01]\d|2[0-3])([0-5]\d)\s+बजे\s+तक/gu)]
 const [reported]=hours,{rawDay,hour,minute,endHour,endMinute}=schedule
 ensure(first.includes('गेल')&&first.includes('बेंगलुरु')&&first.includes('560092')&&first.includes(rawDay)
  &&hours.length===1&&reported[1]===rawDay&&reported[2]===hour&&reported[3]===minute
  &&reported[4]===endHour&&reported[5]===endMinute,'The Bengaluru English and Hindi reporting schedules disagree')
}

function readArchivedMedicalConsultant(pdf,row,clock,translation){
 const text=archiveText(pdf,2),first=norm(pdf.pages[0].text),format=consultantFormat(row)
 const identity=/^GAIL \(India\) Limited \(A Government of India Undertaking\) \(A Maharatna Company\) Advt\. No\.?[: ]\s*(.+?)(?: Date: (\d{2}\.\d{2}\.\d{4}))? (WALK-IN INTERVIEW FOR .+?) GAIL \(India\) Limited/i.exec(first)
 ensure(format&&identity?.[1]===row.id&&consultantNoticeTitle.test(identity[3])
  &&(!identity[2]||date(identity[2])?.iso===row.postedDate.iso),'Archived medical consultant identity differs from the notice card')
 const schedule=format.layout==='reporting-table'?medicalReportingTable(first,text):medicalInterviewInstructions(first,text)
 if(bengaluruConsultantID.test(row.id))verifyBengaluruTranslation(translation,schedule)
 const {rawDay,weekday,hour,minute,endHour,endMinute,venue}=schedule,day=date(rawDay)
 const nativeWeekday=day&&new Intl.DateTimeFormat('en-IN',{weekday:'long',timeZone:'Asia/Kolkata'}).format(new Date(day.iso))
 ensure(day&&row.postedDate.iso<=day.iso&&(!weekday||weekday.toLowerCase()===nativeWeekday.toLowerCase())
  &&format.venue.test(venue),'Archived medical consultant reporting day or venue is unqualified')
 const startsAt=applicationInstant(day,hour,minute)
 const endsAt=endHour?applicationInstant(day,endHour,endMinute):nextIndiaDay(day)
 ensure(startsAt<endsAt&&Date.parse(clock)>=Date.parse(endsAt),'Archived medical consultant reporting is still current or invalid')
 return {excluded:true,id:row.id,kind:endHour?'walk-in-reporting-ended':'walk-in-day-ended',nativeFacts:{
  nativeRequisitionID:row.id,nativeRoleTitle:'Part-Time Medical Consultant',nativeEmployer:'GAIL (India) Limited',
  nativePostedDate:row.postedDate,nativeAdvertisementURL:row.detailURL,nativeWalkInDate:day,nativeReportingVenue:venue,
  ...(row.translationURL?{nativeTranslationURL:row.translationURL,nativeTranslationPages:translation.pages}:{}),
  nativeReportingTime:`${hour}:${minute}`,nativeReportingEndsAt:endHour?endsAt:null,reportingTimezone:'Asia/Kolkata',
  nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function legacyGateWindow(text,row,clock){
 const headings=[...text.matchAll(new RegExp('\\b\\d+ IMPORTANT DATES FOR GATE-'+row.gateCycle+'\\b','gi'))]
 ensure(headings.length===1,'Legacy GATE notice lacks a unique application schedule')
 const section=text.slice(headings[0].index+headings[0][0].length)
  .replace(/\(\s*([0-2]\d[0-5]\d) Hrs onwards\)/gi,'$1 Hours')
  .replace(/\(Till ([0-2]\d[0-5]\d) Hrs\)/gi,'$1 Hours')
 const dayPattern=String.raw`(\d{2}\.\d{2}\.\d{4}|\d{1,2}\s*(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4})`
 const timePattern=String.raw`(?: ([01]\d|2[0-3])([0-5]\d) Hours)?`
 const entryPattern=new RegExp(
  ' FOR GAIL 1 Opening of GAIL website for online submission of application by candidates '+
   'indicating GATE-'+row.gateCycle+' Registration Number '+dayPattern+timePattern+
   ' 2 Last date for submission of online application in GAIL by candidates '+dayPattern+timePattern+
   ' (?=Page \\d+ of \\d+\\b|For detailed information\\b)','gi',
 )
 const entries=[...section.matchAll(entryPattern)]
 ensure(entries.length===1,'Legacy GATE application dates are missing or ambiguous')
 const [,opening,openHour,openMinute,closing,closeHour,closeMinute]=entries[0]
 const parseDay=value=>date(value)??toWrittenDay(new RegExp('^'+writtenDay+'$','i').exec(value)?.slice(1)??[])
 const opens=parseDay(opening),closes=parseDay(closing)
 ensure(opens&&closes&&opens.iso.startsWith(String(row.gateCycle))&&closes.iso.startsWith(String(row.gateCycle))
  &&row.postedDate.iso<=opens.iso&&opens.iso<=closes.iso&&Boolean(openHour)===Boolean(closeHour),
  'Legacy GATE application dates or times are inconsistent')
 ensure(!row.gateSuccessor||row.gateSuccessor.advertisedLastDate.iso===closes.iso,
  'Board and GATE advertisement deadlines disagree')
 if(!openHour)return {openingDay:opens,...archiveDayWindow(closes,row,clock)}
 const opensAt=applicationInstant(opens,openHour,openMinute),closesAt=applicationInstant(closes,closeHour,closeMinute)
 ensure(opensAt<closesAt&&Date.parse(clock)>=Date.parse(closesAt),'The legacy GATE application window is still current or invalid')
 return {opensAt,closesAt,timezone:'Asia/Kolkata',state:'ended'}
}

function correctedGateWindow(text,row,clock,window,corrigendum){
 const correction=normalizeGateText(archiveText(corrigendum,1))
 const ageClause=/^GAIL \(India\) Limited \(A Government of India Undertaking\) RECRUITMENT ADVERTISEMENT CORRIGENDUM Reference Detailed Advertisement No\. (GAIL\/OPEN\/ET\/\d+\/\d{4}) hosted on GAIL website on (\d{2}\.\d{2}\.\d{4}) with regard to CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE in GAIL\. Clause No\. 4\.1 of the aforesaid advertisement has been partially modified as under: [“"]The upper age limit is \d{2} years as on (\d{2}\.\d{2}\.\d{4}) for the post of Executive Trainee in all disciplines\.[”"] Other terms & conditions of the Detailed Advertisement No\. (GAIL\/OPEN\/ET\/\d+\/\d{4}) remain unaltered\. Regd\. Office:/i.exec(correction)
 ensure(row.id===gate2021ID&&row.detailURL===GATE_2021_ADVERTISEMENT&&row.corrigendumURL===gate2021Corrigendum
  &&ageClause?.[1]===row.id&&ageClause[4]===row.id&&date(ageClause[2])?.iso===row.postedDate.iso
  &&date(ageClause[3])?.iso===window.deadlineDay?.iso,'The GATE corrigendum does not confirm the original schedule')
 const times=[...text.matchAll(/\bfrom ([01]\d|2[0-3])([0-5]\d) hrs on (\d{2}\.\d{2}\.\d{4}) till ([01]\d|2[0-3])([0-5]\d) hrs on (\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(times.length===1,'The corrected GATE application hours are missing or ambiguous')
 const [,startHour,startMinute,opens,endHour,endMinute,closes]=times[0]
 ensure(date(opens)?.iso===window.openingDay?.iso&&date(closes)?.iso===window.deadlineDay?.iso,
  'The corrected GATE instructions and schedule disagree')
 const opensAt=applicationInstant(window.openingDay,startHour,startMinute)
 const closesAt=applicationInstant(window.deadlineDay,endHour,endMinute)
 ensure(opensAt<closesAt&&Date.parse(clock)>=Date.parse(closesAt),'The corrected GATE application window is still current or invalid')
 return {opensAt,closesAt,timezone:'Asia/Kolkata',state:'ended'}
}

function readArchivedGateDeadline(pdf,row,clock,corrigendum){
 const legacy=legacyGateTitle.test(normalizeGateText(row.title))
 const text=normalizeGateText(archiveText(pdf,...(legacy?[10,11,12]:[7])))
 const first=normalizeGateText(pdf.pages[0].text),footer=normalizeGateText(pdf.pages.at(-1).text)
 const identities=[...footer.matchAll(/\bAdvt\. No\.:\s*(GAIL\/OPEN\/ET\/\d+A?\/\d{4})\b/gi)]
 const nativeTitle=legacy?/CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE\b/i.test(first):first.includes(normalizeGateText(row.title))
 ensure((legacy||row.gateSuccessor)&&identities.length===1&&identities[0][1]===row.id
  &&/GAIL \(India\) Limited \(A Government of India Undertaking\)/i.test(first)&&nativeTitle
  &&pdf.pages.every((page,index)=>norm(page.text).startsWith(`Page ${index+1} of ${pdf.pages.length} `)),
  'The earlier GATE notice does not establish the board requisition and cycle')
 const window=legacy?legacyGateWindow(text,row,clock)
  :gateWindow(text,row.gateCycle,{...row,advertisedLastDate:row.gateSuccessor.advertisedLastDate})
 const applicationWindow=row.corrigendumURL?correctedGateWindow(text,row,clock,window,corrigendum):window
 if(applicationWindow.closesAt)ensure(Date.parse(clock)>=Date.parse(applicationWindow.closesAt),'The archived GATE application window is still current')
 return {excluded:true,id:row.id,kind:'online-application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativeRoleTitle:row.title,nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,nativeAdvertisementURL:row.detailURL,
  gateCycle:row.gateCycle,successorNotice:row.gateSuccessor??null,applicationWindow:{...applicationWindow,state:'ended'},
  ...(row.corrigendumURL?{corrigendumURL:row.corrigendumURL,nativeCorrigendumPages:corrigendum.pages}:{}),
  nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readPESBDeadline(pdf,row,clock,corrigendum){
 const text=archiveText(pdf,5),first=norm(pdf.pages[0].text)
 const ads=[...first.matchAll(/\bAdvt\.No\.\s*-\s*(\d+\/\d{4})\b/gi)]
 const files=[...first.matchAll(/\bNo\.\s*:\s*(\d+\/\d+\/\d{4}-PESB)\b/gi)]
 const dated=[...first.matchAll(/\bDated\s*:\s*(\d{2}\/\d{2}\/\d{4})\b/gi)]
 const roles=[...first.matchAll(/\b(Chairman & Managing Director|Director ?\((?:Human Resources|Business Development)\)) \d{2}\/\d{2}\/\d{4} Schedule A\b/gi)]
 const issued=dated.length===1?date(dated[0][1]):null
 const role=roles.length===1?roles[0][1].replace('Director(','Director ('):null
 const cmd=row.id===pesbCMD.id
 ensure(ads.length===1&&files.length===1&&issued&&issued.iso<=row.postedDate.iso&&/GAIL \(India\) Limited/i.test(first)
  &&(cmd?files[0][1]===row.id&&issued.iso.slice(0,10)===pesbCMD.issuedOn&&role==='Chairman & Managing Director'
   :ads[0][1]===row.id&&role===pesbDirectorTitles.get(row.title)),
  'The PESB notice does not establish the advertised GAIL post and identity')
 if(cmd)ensure(row.detailURL===pesbCMD.detailURL&&row.corrigendumURL===pesbCMD.corrigendumURL
  &&corrigendum?.bodySHA256===pesbCMD.corrigendumSHA256&&corrigendum.pages?.length===1,
  'The published PESB corrigendum needs review')
 const deadlines=[...text.matchAll(/\bLast time\/date of receipt of complete application duly forwarded to PESB is by ([01]\d|2[0-3])\.([0-5]\d) hours on (\d{2}\/\d{2}\/\d{4})\s*\. No application shall be entertained\b/gi)]
 ensure(deadlines.length===1,'PESB application deadline is missing or ambiguous')
 const [,hours,minutes,rawDay]=deadlines[0],day=date(rawDay)
 ensure(day&&row.postedDate.iso<=day.iso&&(!row.advertisedLastDate||row.advertisedLastDate.iso===day.iso),
  'Board and PESB advertisement deadlines disagree')
 if(cmd){
  const boardTime=/\bLast Date:\s*\d{2}[.\/-]\d{2}[.\/-]\d{4} \((\d{4}) hrs\)$/i.exec(row.nativeText)?.[1]
  ensure(boardTime===hours+minutes,'Board and PESB advertisement deadline times disagree')
 }
 const closesAt=applicationInstant(day,hours,minutes)
 ensure(Date.parse(clock)>=Date.parse(closesAt),'The PESB application window is still current')
 return {excluded:true,id:row.id,kind:'application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativePESBAdvertisementNumber:ads[0][1],nativePESBFileNumber:files[0][1],nativeRoleTitle:role,
  nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,nativeAdvertisementDate:issued,nativeAdvertisementURL:row.detailURL,
  ...(cmd?{corrigendumURL:row.corrigendumURL,nativeCorrigendumSHA256:corrigendum.bodySHA256}:{}),
  applicationWindow:{closesAt,state:'ended',timezone:'Asia/Kolkata'},nativePDFPages:pdf.pages,applicationsVisited:false}}
}

function readRevisedRecruitmentDeadline(pdf,row,clock,corrigendum){
 const text=archiveText(pdf,19),correction=archiveText(corrigendum,1)
 const ids=[...new Set([...text.matchAll(/\bADVT:\s*(GAIL\/OPEN\/MISC\/\d+\/\d{4})\b/gi)].map(match=>match[1]))]
 const references=[...correction.matchAll(/Reference Detailed Advertisement No\.\s*(GAIL\/OPEN\/MISC\/\d+\/\d{4}) hosted on GAIL website on (\d{2}\.\d{2}\.\d{4})/gi)]
 ensure(ids.length===1&&ids[0]===row.id&&references.length===1&&references[0][1]===row.id
  &&date(references[0][2])?.iso===row.postedDate.iso&&/GAIL \(INDIA\) LIMITED/i.test(pdf.pages[0].text)
  &&/GAIL \(India\) Limited.*RECRUITMENT ADVERTISEMENT CORRIGENDUM/i.test(correction),
  'The revised GAIL notice and corrigendum do not name the same recruitment')
 const schedule=[...text.matchAll(/11\.19 IMPORTANT DATES # Activity Date 1 Commencement of On-Line registration of application by candidates (\d{2}\.\d{2}\.\d{4}) \(([01]\d|2[0-3])\.([0-5]\d) hrs\.\) 2 Last date for on-line registration of application by candidates (\d{2}\.\d{2}\.\d{4}) \(([01]\d|2[0-3])\.([0-5]\d) hrs\.\) 12\. IMPORTANT INSTRUCTIONS/gi)]
 const extended=[...correction.matchAll(/The last date for filling up the online application form has been further extended up to ([01]\d|2[0-3])([0-5]\d) hrs on (\d{2}\.\d{2}\.\d{4})\b/gi)]
 ensure(schedule.length===1&&extended.length===1&&extended[0][3]===schedule[0][4]
  &&extended[0][1]===schedule[0][5]&&extended[0][2]===schedule[0][6],
  'The revised advertisement and corrigendum give different deadlines')
 const applicationWindow=archivedApplicationWindow(row,clock,schedule)
 return {excluded:true,id:row.id,kind:'online-application-window-ended',nativeFacts:{nativeRequisitionID:row.id,
  nativeRoleTitle:row.title,nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,
  revisedAdvertisementURL:row.detailURL,corrigendumURL:row.corrigendumURL,
  applicationWindow,nativePDFPages:pdf.pages,nativeCorrigendumPages:corrigendum.pages,applicationsVisited:false}}
}

export function readArchivedNotice(pdf,row,clock,supportingNotice){
 if(row.archiveDeadlineKind==='gandhar-medical')return readGandharApplicationDeadline(pdf,row,clock)
 if(row.archiveDeadlineKind==='pata-medical')return readPataApplicationDeadline(pdf,row,clock)
 if(row.archiveDeadlineKind==='mansharampura-medical')return readMansharampuraDeadline(pdf,row,clock)
 if(row.archiveDeadlineKind==='medical-consultant-walk-in')return readArchivedMedicalConsultant(pdf,row,clock,supportingNotice)
 if(row.archiveDeadlineKind==='revised-recruitment')return readRevisedRecruitmentDeadline(pdf,row,clock,supportingNotice)
 if(row.archiveDeadlineKind==='online-recruitment')return readOnlineRecruitmentDeadline(pdf,row,clock)
 if(row.archiveDeadlineKind==='unnumbered-recruitment')return readUnnumberedDeadline(pdf,row,clock)
 if(row.archiveDeadlineKind==='archived-gate')return readArchivedGateDeadline(pdf,row,clock,supportingNotice)
 if(row.archiveDeadlineKind==='pesb-recruitment')return readPESBDeadline(pdf,row,clock,supportingNotice)
 if(vijaipurApplicationID.test(row.id))return readVijaipurApplicationDeadline(pdf,row,clock)
 if(ranchiAuthorityID.test(row.id))return readRanchiAuthorityExpiry(pdf,row,clock)
 return readMedicalNotice(pdf,row,clock)
}

export function readRanchiMedicalNotice(paragraphs,row,clock){
 ensure(/^GAIL\/Ranchi\/Part time\/Doctor\/\d{4}$/i.test(row.id)
  &&/WALK[- ]IN INTERVIEW FOR A PART[- ]TIME MEDICAL CONSULTANT ON TEMPORARY TENURE BASIS/i.test(row.title),'Unsupported DOCX medical notice')
 const original=paragraphs.join('\n')
 const notice=paragraphs.filter(text=>/^Advt\. No\.:/i.test(text))
 const identity=/^Advt\. No\.:\s*(.+?)\s*Date:\s*(\d{2}\.\d{2}\.\d{4})$/i.exec(notice[0]??'')
 ensure(notice.length===1&&identity?.[1]===row.id
  &&date(identity[2])?.iso===row.postedDate?.iso
  &&paragraphs.some(text=>/^GAIL \(India\) Limited\s*\(A Government of India Undertaking\)/.test(text))
  &&paragraphs.includes(row.title),'DOCX employer, requisition, posting day or title differs from the notice card')

 const worksite=paragraphs.find(text=>text.startsWith('GAIL (India) Limited intends to engage')
  &&/for its Office at Ranchi for the following post/i.test(text))
 const venue=paragraphs[paragraphs.indexOf('Place of Reporting')+1]
 ensure(worksite&&/District Ranchi, Jharkhand\s+[–-]\s+\d{6}\./.test(venue),'Document does not establish the Ranchi workplace')
 const roleIndex=paragraphs.indexOf('Part-Time Medical Consultant')
 const [title,count,criteria,visits,selection]=paragraphs.slice(roleIndex,roleIndex+5)
 ensure(roleIndex>=5&&paragraphs[roleIndex-4]==='No. of Vacancies'&&/^[1-9]\d*$/.test(count)
  &&/\bMBBS\b/.test(criteria)&&/\bhours? duration\b/.test(visits)&&selection==='Walk-in Interview',
 'DOCX role, essential qualifications or vacancy row is incomplete')

 const reportingDay=date(paragraphs[paragraphs.indexOf('Date')+1])
 const reportingTime=paragraphs[paragraphs.indexOf('Reporting Time')+1]
 ensure(reportingDay&&/^(?:[01]\d|2[0-3])[0-5]\d Hrs\.$/.test(reportingTime)
  &&row.postedDate&&Date.parse(row.postedDate.iso)<=Date.parse(reportingDay.iso),'DOCX reporting date, time or posting chronology is invalid')
 const nextDay=nextIndiaDay(reportingDay)
 const facts={nativeRequisitionID:row.id,nativeEmployer:'GAIL (India) Limited',nativePostedDate:row.postedDate,
  nativeWalkInDate:reportingDay,nativeReportingTime:reportingTime,reportingTimezone:'Asia/Kolkata',nativeClosingDate:null,
  nativeVacancyCount:Number(count),nativeJobWorkplaceSection:worksite,nativeApplicationFormURL:applicationForm(row),applicationsVisited:false}
 if(Date.parse(clock)>=Date.parse(nextDay))return{excluded:true,id:row.id,kind:'walk-in-day-ended',nativeFacts:facts}
 return{source:SOURCE,company:COMPANY,title,jobId:row.id,requisitionId:row.id,country:'India',city:'Ranchi',state:'Jharkhand',
  location:'Ranchi, India',sourceUrl:row.detailURL,link:row.detailURL,applyUrl:null,jobDescription:original,minimumQualification:criteria,
  postingDate:row.postedDate.iso,postedAt:row.postedDate.iso,closingDate:null,employmentType:'Part Time',nativeFacts:facts,
  sourceDetailComplete:true,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:clock}
}

function readVijaipurExpiry(pdf,row,clock){
 ensure(pdf?.pages?.length===8&&pdf.pages.every((page,index)=>page.page===index+1&&typeof page.text==='string'
  &&/GAIL \(INDIA\) LIMITED/.test(page.text)&&norm(page.text).includes('Page: '+page.page+' ')),
  'Complete Vijaipur notice text missing')
 const original=pdf.pages.map(page=>page.text).join('\n')
 const identity=[...original.matchAll(/\bADVT:\s*(GAIL\/VIJP\/MED\/CONSUL\/\d+\/\d{4})\b/g)]
 ensure(identity.length===1&&identity[0][1]===row.id&&row.title==='ENGAGEMENT OF MEDICAL CONSULTANTS ON TEMPORARY TENURE BASIS'
  &&/GAIL \(INDIA\) LIMITED/.test(original)&&/GAIL Hospital, Vijaipur\s*,\s*District\s*-\s*Guna\s*–\s*473 112\s*\(Madhya Pradesh\)/.test(original),
 'Vijaipur notice employer, requisition, title or workplace changed')
 const schedule=/10\.15 IMPORTANT DATES # Activity Date 1 Walk in Interview for SDMO\/GDMO ([A-Z][a-z]{2} \d{1,2}, \d{4}) \((\d{2}\.\d{2} hrs\.)\) 2 Walk in Interview for Medical Consultants-Part Time ([A-Z][a-z]{2} \d{1,2}, \d{4}) \((\d{2}\.\d{2} hrs\.)\) 10\.16/.exec(norm(pdf.pages[7].text))
 ensure(schedule&&[schedule[2],schedule[4]].every(time=>/^(?:[01]\d|2[0-3])\.[0-5]\d hrs\.$/.test(time)),
  'Vijaipur walk-in schedule does not reconcile')
 const dates=[schedule[1],schedule[3]].map(value=>{
  const [month,day,year]=value.replace(',','').split(' ')
  const index='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(month)+1
  return index?date(`${day.padStart(2,'0')}.${String(index).padStart(2,'0')}.${year}`):null
 })
 ensure(row.postedDate&&dates.every(day=>day&&Date.parse(row.postedDate.iso)<=Date.parse(day.iso)),'Vijaipur reporting chronology is invalid')
 ensure(dates.every(day=>Date.parse(clock)>=Date.parse(nextIndiaDay(day))),
  'Vijaipur notice includes an upcoming walk-in date; individual role details are unqualified')
 return{excluded:true,id:row.id,kind:'walk-in-days-ended',nativeFacts:{nativeRequisitionID:row.id,nativeEmployer:'GAIL (India) Limited',
  nativePostedDate:row.postedDate,nativeWalkInDates:dates,nativeReportingTimes:[schedule[2],schedule[4]],
  reportingTimezone:'Asia/Kolkata',nativeClosingDate:null,nativePDFPages:pdf.pages,applicationsVisited:false}}
}
