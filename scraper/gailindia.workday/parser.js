import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {requireNative,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
export const SOURCE='gailindia',COMPANY='GAIL India',BOARD='https://www.gailonline.com/Vacancies.html'
const ensure=(value,message)=>requireNative(value,'GAIL: '+message)
const date=value=>{
 const m=/^(\d{2})[.\/-](\d{2})[.\/-](\d{4})$/.exec(value||'')
 return m?nativeDate(`${m[3]}-${m[2]}-${m[1]}`,{required:true}):null
}
const indiaOffsetMinutes=330
const monthNames='January February March April May June July August September October November December'.split(' ')
const gateTitle=/^CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE THROUGH GATE-(\d{4})$/i
const gateRequisition=/^GAIL\/OPEN\/ET\/\d+[A-Z]?\/\d{4}$/
const normalizeGateText=value=>norm(value).replace(/[\u2010-\u2014]/g,'-')
const gateCycle=(title,id)=>gateRequisition.test(id??'')?Number(gateTitle.exec(normalizeGateText(title??''))?.[1])||null:null
const nextIndiaDay=day=>new Date(Date.parse(day.iso)+(1440-indiaOffsetMinutes)*60000).toISOString()
const deadlineRevision=/\b(?:addendum|corrigendum|extension|extend(?:ed|s)?|re[- ]?open(?:ed|ing)?|reschedul\w*)\b/i
const regionalMedicalID=/^GAIL\/(BHOPAL|KCS|VIJP)\/MED\/PART CONSL\/\d+\/\d{4}$/i
const kolkataMedicalID=/^GAIL\/KOLKATA\/HR\/MEDICAL_CONSULTANT\/\d{4}\/\d+$/

function elapsedBoardDeadline(row,rows,clock){
 const {id,title,postedDate,advertisedLastDate}=row
 if(!id||!title||!advertisedLastDate||advertisedLastDate.iso<postedDate.iso)return null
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
 const archivedMedicalCandidates=older.filter(row=>{
  if(!row.id||!row.title||!row.detailURL?.endsWith('.pdf')||row.advertisedLastDate
   ||!regionalMedicalID.test(row.id)&&!kolkataMedicalID.test(row.id))return false
  const id=row.id.toLowerCase()
  return !rows.some(other=>other!==row&&(other.id?.toLowerCase()===id
   ||other.nativeText.toLowerCase().includes(id)&&deadlineRevision.test(other.nativeText)))
   &&!deadlineRevision.test(row.title)&&!row.links.some(link=>deadlineRevision.test(link.text))
 }).slice(0,10-candidates.length)
 return{rows,recent,candidates,archivedMedicalCandidates,elapsedBoardDeadlines,nativeNoticeInventory:{observedNoticeCards:cards.length,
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
