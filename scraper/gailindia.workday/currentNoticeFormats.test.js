import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { collectNativeNotices } from './collector.js'
import { BOARD, GATE_2021_ADVERTISEMENT, MANSHARAMPURA_NOTICE, readArchivedNotice, readBoard, readGateRecruitmentNotice, readMedicalNotice } from './parser.js'

const id = 'GAIL/Ranchi/Part time/Doctor/2026'
const title = 'WALK-IN INTERVIEW FOR A PART-TIME MEDICAL CONSULTANT ON TEMPORARY TENURE BASIS'
const detailURL = 'https://www.gailonline.com/careers/currentOpnning/Detailed-Advertisement.docx'
const formURL = 'https://www.gailonline.com/careers/currentOpnning/Application_format.docx'
const board = Buffer.from('<title>GAIL India Limited</title><script>const careerData = { current: ' +
  '`<div class="vacancy-card"><h3>' + title + '</h3><p>ADVERTISEMENT NO: ' + id +
  '</p><p>Post Date: 12.12.2026</p><a href="' + detailURL + '">Detailed Advertisement</a>' +
  '<a href="' + formURL + '">Application Form</a></div>`, events: "" }</script>')

async function makeDocxTransport() {
  const paragraphs = [
    'GAIL (India) Limited(A Government of India Undertaking)',
    'Advt. No.: ' + id + 'Date: 12.12.2026',
    title,
    'GAIL (India) Limited intends to engage a part-time Medical Professional for its Office at Ranchi for the following post.',
    'Post', 'No. of Vacancies', 'Minimum Essential Qualification', 'No. of Visits and Duration', 'Method of Selection',
    'Part-Time Medical Consultant', '1', 'MBBS and post-qualification experience.', 'One visit of 02 hours duration.', 'Walk-in Interview',
    'Date', '28.12.2026', 'Reporting Time', '1100 Hrs.', 'Place of Reporting', 'GAIL office, District Ranchi, Jharkhand – 835303.',
  ]
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<Types/>')
  zip.file('word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paragraphs.map(value => '<w:p><w:r><w:t>' + value + '</w:t></w:r></w:p>').join('') +
    '</w:body></w:document>')
  const document = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, detailURL].includes(url))
    reads.push(url)
    const listing = url === BOARD
    return { url, status: 200, bodyComplete: true, body: listing ? board : document,
      headers: { 'content-type': listing ? 'text/html' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } }
  }
  return { reads, transport }
}

const archiveID = 'GAIL/BHOPAL/MED/PART CONSL/01/2026'
const archiveURL = 'https://www.gailonline.com/careers/currentOpnning/Regional-Medical.pdf'
const archiveBoard = '<title>GAIL India Limited</title><script>const careerData = { current: ' +
  '`<div class="vacancy-card"><h3>ENGAGEMENT OF MEDICAL CONSULTANT – WALK-IN MODE</h3>' +
  '<p>ADVERTISEMENT NO: ' + archiveID + '</p><p>Post Date: 09.09.2026</p>' +
  '<a href="' + archiveURL + '">Detailed Advertisement</a></div>`, events: "" }</script>'

function regionalPDF(tableDate = '30 .09.2026') {
  return { pages: [
    'GAIL (INDIA) LIMITED BHOPAL ZONAL OFFICE ENGAGEMENT OF MEDICAL CONSULTANT ADVT NO. ' + archiveID,
    'Temporary visiting medical consultant',
    '# DATE VENUE REPORTING TIME 1 ' + tableDate + ' (Wednesday) ' +
      'GAIL Bhopal Zonal Office, Bhopal, Madhya Pradesh - 462026 11:30 Hrs – 17:00 Hrs 7.3 Candidates',
    '8.9 IMPORTANT DATES # Activity Date 1 Date of Walk-In Interview 30 .09.2026 (Wednesday) 9. IMPORTANT INSTRUCTIONS',
  ].map((text, index) => ({ page: index + 1, text })) }
}

test('GAIL reconciles an older regional medical PDF and counts its ended walk-in separately from unresolved cards', async () => {
  const reads = []
  const transport = async url => {
    reads.push(url)
    assert.ok([BOARD, archiveURL].includes(url))
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? archiveBoard : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, parsePdf: async () => regionalPDF(), now: () => '2026-12-30T00:00:00Z' })
  assert.deepEqual(reads, [BOARD, archiveURL, BOARD])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.archivedMedicalClosures.map(row => row.id), [archiveID])
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('GAIL leaves conflicting regional schedule dates and ongoing walk-in days unresolved', () => {
  const row = readBoard(archiveBoard, '2026-12-30T00:00:00Z').archivedNoticeCandidates[0]
  assert.throws(() => readMedicalNotice(regionalPDF('29.09.2026'), row, '2026-12-30T00:00:00Z'), /does not reconcile/)
  assert.throws(() => readMedicalNotice(regionalPDF(), row, '2026-09-30T18:29:59Z'), /still current/)
  assert.equal(readMedicalNotice(regionalPDF(), row, '2026-09-30T18:30:00Z').kind, 'walk-in-day-ended')
})

const vijaipurID = 'GAIL/VIJP/MED/CONSUL/2026'
const vijaipurURL = 'https://www.gailonline.com/careers/currentOpnning/Extended-Advertisement.pdf'
const vijaipurForm = '<a href="/careers/currentOpnning/Vijaipur-Application.pdf">Application Form</a>'
const vijaipurTitle = 'ENGAGEMENT OF MEDICAL CONSULTANTS – FULL TIME SHIFT DUTY MEDICAL OFFICERS (SDMO) ON TEMPORARY TENURE BASIS'
const archivedCard = (id, title, posted, links) =>
  '<div class="vacancy-card"><h3>' + title + '</h3><p>ADVERTISEMENT NO: ' + id +
  '</p><p>Post Date: ' + posted + '</p>' + links + '</div>'
const archivePage = cards => '<title>GAIL India Limited</title><script>const careerData = { current: ' +
  '`' + cards.join('') + '`, events: "" }</script>'
const vijaipurBoard = archivePage([
  archivedCard(vijaipurID, vijaipurTitle, '08.04.2026',
    '<a href="/careers/currentOpnning/English-Posting.jpg">English Newspaper</a>' +
    '<a href="/careers/currentOpnning/Hindi-Posting.jpg">Hindi Newspaper</a>' + vijaipurForm),
  archivedCard(vijaipurID, vijaipurTitle.replace(' – ', '- '), '06.04.2026',
    '<a href="' + vijaipurURL + '">Detailed Advertisement</a>' + vijaipurForm),
])
const archivedPDF = texts => ({ pages: texts.map((text, index) => ({ page: index + 1, text })) })
const vijaipurPDF = archivedPDF([
  'GAIL (INDIA) LIMITED VIJAIPUR ENGAGEMENT OF MEDICAL CONSULTANTS- FULL TIME SHIFT DUTY MEDICAL OFFICERS (SDMO)',
  'Terms of recruitment', 'Qualifications and experience',
  'The last date for receipt of application is 1700 hrs on April 17, 2026 with the subject APPLICATION FOR THE POST.',
  'Selection process', 'General instructions',
  '10.15 IMPORTANT DATES # Activity Date 1 Last date for forwarding of application by candidates to e- mail- medical@gail.co.in ' +
    'April 17, 2026 (17.00 hrs.) 10.16 Notice period ADVT: ' + vijaipurID,
])

test('GAIL reconciles matching detailed and newspaper cards to one Vijaipur recruitment deadline', async () => {
  const clock = '2026-12-30T00:00:00Z'
  const reads = []
  const transport = async url => {
    reads.push(url)
    assert.ok([BOARD, vijaipurURL].includes(url))
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? vijaipurBoard : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, parsePdf: async () => vijaipurPDF, now: () => clock })
  assert.deepEqual(reads, [BOARD, vijaipurURL, BOARD])
  const evidence = jobs.nativeCollectionEvidence
  assert.equal(evidence.archivedEndedNoticeCardCount, 2)
  assert.equal(evidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  assert.deepEqual(evidence.archivedNoticeClosures.map(fact => [fact.kind, fact.nativeFacts.applicationWindow.closesAt]), [
    ['email-application-window-ended', '2026-04-17T11:30:00.000Z'],
  ])
  const [row] = readBoard(vijaipurBoard, clock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(vijaipurPDF, row, '2026-04-17T11:29:59Z'), /still current/)
  const revised = vijaipurBoard.replace('Hindi Newspaper', 'Corrigendum')
  assert.deepEqual(readBoard(revised, clock).archivedNoticeCandidates, [])
})

test('GAIL requires both published dates and an ended local day for the Ranchi authority interview', () => {
  const id = 'GAIL/CA/Jharkhand/Temporary Tenure/ 2026'
  const row = { id, title: 'Engagement for the position of Competent Authority (Temporary Tenure)',
    postedDate: { iso: '2026-03-16T00:00:00.000Z' } }
  const page = 'GAIL (India) Limited (A Government of India Undertaking) Advt. No: ' + id +
    ' WALK-IN INTERVIEW FOR COMPETENT AUTHORITY ON TEMPORARY TENURE BASIS. ' +
    'Particulars Details 1 Date 30.03.2026 2 Day Monday 3 Reporting Time 1130 Hrs. 4 Place of reporting ' +
    'GAIL(India) Limited, Eastern Region Headquarters, Ranchi, Jharkhand - 835303 TERMS OF ENGAGEMENT OF COMPETENT AUTHORITY'
  const pdf = archivedPDF([page, 'Bring the required records during Walk-in Interview on 30.03.2026.'])
  assert.throws(() => readArchivedNotice(pdf, row, '2026-03-30T18:29:59Z'), /still current/)
  const closed = readArchivedNotice(pdf, row, '2026-03-30T18:30:00Z')
  assert.equal(closed.kind, 'walk-in-day-ended')
  assert.equal(closed.nativeFacts.nativeRoleTitle, 'Competent Authority')
  const conflict = archivedPDF([page, 'Bring the required records during Walk-in Interview on 31.03.2026.'])
  assert.throws(() => readArchivedNotice(conflict, row, '2026-12-30T00:00:00Z'), /does not reconcile/)
})

test('GAIL uses the original Gandhar advertisement to identify an unnumbered board notice', async () => {
  const id = 'GAIL/GDR/OPEN/HR/MED/2023'
  const title = 'REQUIREMENT OF FULL TIME FACTORY MEDICAL OFFICER ON TEMPORARY TENURE BASIS'
  const detailURL = 'https://www.gailonline.com/careers/currentOpnning/Gandhar-medical.pdf'
  const card = archivedCard('\u2014', title, '31.05.2023', '<p>Last Date: 12.06.2023</p>' +
    '<a href="' + detailURL + '">Brief Advertisement PDF (226 KB)</a>')
  const text = [
    'GAIL (India) Limited (A Government of India Undertaking) GAS PROCESSING UNIT, GANDHAR ' + title,
    'Qualifications', 'Selection', 'How to apply',
    '8.14 IMPORTANT DATES # Activity Date 1 Commencement of forwarding of application by candidates 31.05.2023 (11.00 hrs.) ' +
      '2 Last date for forwarding of application by candidates 12.06.2023 (17.00 hrs.) 9. IMPORTANT INSTRUCTIONS',
    'Advertisement No: ' + id,
  ]
  const html = archivePage([card])
  const clock = '2026-12-30T00:00:00Z'
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, detailURL].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, parsePdf: async () => archivedPDF(text), now: () => clock })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  const evidence = jobs.nativeCollectionEvidence
  assert.deepEqual(evidence.elapsedBoardDeadlines, [])
  assert.equal(evidence.archivedEndedNoticeCardCount, 1)
  assert.equal(evidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  const [fact] = evidence.archivedNoticeClosures
  assert.equal(fact.id, id)
  assert.equal(fact.nativeFacts.nativeAdvertisementURL, detailURL)
  assert.equal(fact.nativeFacts.applicationWindow.closesAt, '2023-06-12T11:30:00.000Z')
  const [row] = readBoard(html, clock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(archivedPDF(text.slice(0, 5).concat('Terms')), row, clock), /notice identity differs/)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)

  const numberedID = 'GAIL/GDR/OPEN/HR/MED/2025'
  const numberedHTML = archivePage([archivedCard(numberedID, title + ' AT GAIL GANDHAR', '30.04.2025',
    '<a href="' + detailURL + '">Detailed Advertisement PDF (103 KB)</a>')])
  const numberedText = [text[0], text[1], text[2],
    text[4].replace('31.05.2023', '30.04.2025').replace('12.06.2023', '16.05.2025'), 'Advertisement No: ' + numberedID]
  const [numbered] = readBoard(numberedHTML, clock).archivedNoticeCandidates
  assert.equal(readArchivedNotice(archivedPDF(numberedText), numbered, clock).nativeFacts.applicationWindow.closesAt,
    '2025-05-16T11:30:00.000Z')
  assert.throws(() => readArchivedNotice(archivedPDF([...numberedText.slice(0, 4), text[5]]), numbered, clock), /notice identity differs/)
})

test('GAIL uses the Pata factory notice deadline when the board omits it', () => {
  const id = 'GAIL/Pata/MS/Temporary/Med Professionals AFIH/25-26/2'
  const title = 'REQUIREMENT OF FULL TIME SHIFT DUTY FACTORY MEDICAL OFFICER (AFIH CERTIFIED) ON TEMPORARY TENURE BASIS'
  const detailURL = 'https://www.gailonline.com/careers/currentOpnning/Pata-advertisement.pdf'
  const card = archivedCard(id, title, '13.03.2026', '<a href="' + detailURL + '">Detailed Advertisement PDF (263 KB)</a>')
  const text = [
    '1 GAIL (India) Limited (A Government of India Undertaking) (A Maharatna Company) Advt. No. ' + id + ' ' + title,
    '2 Terms of the recruitment advertisement',
    '3 HOW TO APPLY: Send the application to GAIL (India) Limited, Pata, Dist. \u2013 Auraiya, Uttar Pradesh, PIN 206241. ' +
      'Duly Completed application form along with above documents must reach the above address by 17:45 Hrs, 07.04.2026 by e-mail or registered post.',
    '4 Application Format',
  ]
  const clock = '2026-12-30T00:00:00Z'
  const [row] = readBoard(archivePage([card]), clock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(archivedPDF(text), row, '2026-04-07T12:14:59Z'), /still current/)
  const fact = readArchivedNotice(archivedPDF(text), row, clock)
  assert.equal(fact.nativeFacts.nativeRequisitionID, id)
  assert.deepEqual(fact.nativeFacts.applicationWindow, { closesAt: '2026-04-07T12:15:00.000Z', state: 'ended', timezone: 'Asia/Kolkata' })
  const revised = archivePage([card.replace('</div>', '<a href="/careers/currentOpnning/Extension.pdf">Extension</a></div>')])
  assert.deepEqual(readBoard(revised, clock).archivedNoticeCandidates, [])
})

test('GAIL reconciles repeated Pata deadlines and accepts the separate shift-duty format', () => {
  const visitingId = 'GAIL/Pata/MS/Contract/Medical Professionals/01/2025'
  const visitingTitle = 'Recruitment of Visiting Medical Consultants (Part-time) on Temporary Tenure Basis at Dhanwantri Hospital, GAIL Gaon, Dibiyapur, Auraiya, UP'
  const shiftId = 'GAIL/Pata/MS/Temporary/Med Professionals/25-26/2'
  const shiftTitle = 'REQUIREMENT OF FULL TIME SHIFT DUTY MEDICAL OFFICER (SDMO) ON TEMPORARY TENURE BASIS'
  const detail = '<a href="/careers/currentOpnning/Medical-Pata.pdf">Detailed Advertisement PDF (160 KB)</a>'
  const firstPage = (id, title) => 'GAIL (India) Limited (A Government of India Undertaking) Advt. No. ' + id + ' ' + title
  const address = 'New Polymer Bhawan, GAIL (India) Limited, Pata, District - Auraiya, Uttar Pradesh, PIN 206241'
  const deadline = 'Duly Completed application form along with above documents must reach the above address by 17:45 Hrs, 23.06.2025.'
  const clock = '2026-12-30T00:00:00Z'
  const [visiting, shift] = readBoard(archivePage([
    archivedCard(visitingId, visitingTitle, '02.06.2025', detail),
    archivedCard(shiftId, shiftTitle, '24.02.2025', detail),
  ]), clock).archivedNoticeCandidates
  const visitingText = [firstPage(visitingId, visitingTitle), address + ' latest by 17:45 Hrs, 23.06.2025.', deadline, 'Application Format']
  assert.equal(readArchivedNotice(archivedPDF(visitingText), visiting, clock).nativeFacts.applicationWindow.closesAt, '2025-06-23T12:15:00.000Z')
  assert.throws(() => readArchivedNotice(archivedPDF([
    visitingText[0], visitingText[1].replace('17:45', '17:30'), visitingText[2], visitingText[3],
  ]), visiting, clock), /instructions and deadline disagree/)
  const shiftText = [firstPage(shiftId, shiftTitle), address,
    'Duly Completed application form along with the above documents must reach the above address latest by17:45 Hrs of 08.03.2025.',
    'Application Format']
  assert.equal(readArchivedNotice(archivedPDF(shiftText), shift, clock).nativeFacts.applicationWindow.closesAt, '2025-03-08T12:15:00.000Z')
})

const consultantTitle = 'WALK-IN INTERVIEW FOR PART TIME MEDICAL CONSULTANT ON TEMPORARY TENURE BASIS'
const consultantHeader = (id, title = consultantTitle) => 'GAIL (India) Limited (A Government of India Undertaking) ' +
  '(A Maharatna Company) Advt. No: ' + id + ' ' + title + ' GAIL (India) Limited is hiring a part-time medical consultant. '
const consultantDetail = '<a href="/careers/currentOpnning/Part-Time-Medical.pdf">Detailed Advertisement PDF (89 KB)</a>'
const archiveClock = '2026-12-30T00:00:00Z'

test('GAIL confirms the Mumbai reporting table against the repeated interview date', () => {
  const id = 'GAIL/Mumbai/HR/MEDICAL_CONSULTANT/2025/1'
  const [row] = readBoard(archivePage([archivedCard(id, consultantTitle, '16.07.2025', consultantDetail)]), archiveClock).archivedNoticeCandidates
  const first = consultantHeader(id) + 'Particulars Details 1. Date 22.07.2025 2. Day Tuesday ' +
    '3. Reporting Time 11:00 Hrs. to 13:00 Hrs. 4. Place of Reporting GAIL (India) Limited, GAIL Bhawan, Navi Mumbai, Maharashtra, 400614'
  const repeat = 'Bring your application during Walk-in Interview on 22.07.2025.'
  const pdf = archivedPDF([first, repeat])
  assert.throws(() => readArchivedNotice(pdf, row, '2025-07-22T07:29:59Z'), /still current/)
  assert.equal(readArchivedNotice(pdf, row, '2025-07-22T07:30:00Z').nativeFacts.nativeReportingEndsAt, '2025-07-22T07:30:00.000Z')
  assert.throws(() => readArchivedNotice(archivedPDF([first, repeat.replace('22.07', '23.07')]), row, archiveClock), /do not reconcile/)
  assert.throws(() => readArchivedNotice(archivedPDF([first.replace('Tuesday', 'Wednesday'), repeat]), row, archiveClock), /day or venue/)
})

test('GAIL keeps a Ranchi walk-in with only a reporting start through the local day', () => {
  const id = 'GAIL/Ranchi/Part time/Doctor/2025'
  const title = consultantTitle.replace('FOR PART', 'FOR A PART')
  const [row] = readBoard(archivePage([archivedCard(id, title, '27.05.2025', consultantDetail)]), archiveClock).archivedNoticeCandidates
  const first = consultantHeader(id + ' Date: 27.05.2025', title) + 'Particulars Details 1 Date 16.06.2025 2 Day Monday ' +
    '3 Reporting Time 1100 Hrs. 4 Place of reporting GAIL (India) Limited, Conference Hall, Doranda, Ranchi, Jharkhand - 834002'
  const pdf = archivedPDF([first, 'Bring your application during Walk-in Interview on 16.06.2025.'])
  assert.throws(() => readArchivedNotice(pdf, row, '2025-06-16T18:29:59Z'), /still current/)
  const ended = readArchivedNotice(pdf, row, '2025-06-16T18:30:00Z')
  assert.equal(ended.kind, 'walk-in-day-ended')
  assert.equal(ended.nativeFacts.nativeReportingEndsAt, null)
})

test('GAIL confirms Bhubaneswar interview hours from the original application instructions', () => {
  const id = 'GAIL/BHUBANESWAR/MEDICALCONSULTANT/PART-TIME/2025'
  const [row] = readBoard(archivePage([archivedCard(id, consultantTitle, '25.07.2025', consultantDetail)]), archiveClock).archivedNoticeCandidates
  const first = consultantHeader(id) + 'Walk-In-Interview shall be organized on 01.08.2025 for the Post of Part-Time MEDICAL CONSULTANT ' +
    'at GAIL (India) Ltd, 610, 6 th Floor, Utkal Signature, Pahala, Bhubaneswar, Odisha, 752101.'
  const instructions = 'Bring your application during Walk-in Interview on 01.08.2025 from 11:00 Hours to 16:00 Hours.'
  const fact = readArchivedNotice(archivedPDF([first, instructions]), row, archiveClock)
  assert.equal(fact.nativeFacts.nativeReportingEndsAt, '2025-08-01T10:30:00.000Z')
  assert.throws(() => readArchivedNotice(archivedPDF([first, instructions.replace('01.08', '02.08')]), row, archiveClock), /do not reconcile/)
})

test('GAIL leaves the unspecified Pata closing time blank and waits for the local deadline day to end', () => {
  const id = 'GAIL/Pata/MS/Contract/Medical Professionals/01/22-23'
  const title = 'Recruitment of Medical Consultants on Temporary Tenure Basis'
  const [row] = readBoard(archivePage([archivedCard(id, title, '02.05.2022', consultantDetail)]), archiveClock).archivedNoticeCandidates
  const pdf = archivedPDF([
    'GAIL (India) Limited (A Government of India Undertaking) Advt. No. ' + id + ' ' + title,
    'Send the form to GAIL (India) Limited, Pata, Dist. - Auraiya, Uttar Pradesh, PIN 206241.',
    'Duly Completed application form along with above documents must reach the above address by 18 th May 2022 by e-mail or registered post.',
  ])
  assert.throws(() => readArchivedNotice(pdf, row, '2022-05-18T18:29:59Z'), /application day is still current/)
  const window = readArchivedNotice(pdf, row, '2022-05-18T18:30:00Z').nativeFacts.applicationWindow
  assert.equal(window.deadlineDay.iso, '2022-05-18T00:00:00.000Z')
  assert.equal(window.closesAt, null)
  assert.equal(window.localDeadlineDayEndedAt, '2022-05-18T18:30:00.000Z')
})

test('GAIL follows the declared Mansharampura advertisement and reconciles its two printed deadline dates', async () => {
  const id = 'GAIL/MANSARAMPURA/MEDICAL CONSULTANT/2025'
  const title = 'ENGAGEMENT OF MEDICAL CONSULTANT (Purely on Contract Basis)'
  const card = archivedCard(id, title, '09.05.2025', '<a href="' + MANSHARAMPURA_NOTICE + '">Detailed Advertisement PDF (103 KB)</a>')
  const html = archivePage([card])
  const text = [
    'Page 1 of 6 GAIL (India) Limited Subject: - ' + title + ' Last date for receipt of Duly Filled application is 15 May, 2025 ' +
      'GAIL (India) Limited, Mansharampura (Jaipur) is looking for a medical consultant.',
    'GAIL (India) Limited, Village: - Mansharampura; Post: - Niwaru (Jhotwara), Jaipur-302012 (Rajasthan).',
    'Qualifications', 'Instructions', 'Last date for receipt of Duly Filled application is 15 May, 2025', 'Application Form',
  ]
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, MANSHARAMPURA_NOTICE].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, parsePdf: async () => archivedPDF(text), now: () => archiveClock })
  assert.deepEqual(reads, [BOARD, MANSHARAMPURA_NOTICE, BOARD])
  const [fact] = jobs.nativeCollectionEvidence.archivedNoticeClosures
  assert.equal(fact.nativeFacts.nativeBoardNoticeID, id)
  assert.equal(fact.nativeFacts.nativeRequisitionID, null)
  assert.equal(fact.nativeFacts.applicationWindow.localDeadlineDayEndedAt, '2025-05-15T18:30:00.000Z')
  const [row] = readBoard(html, archiveClock).archivedNoticeCandidates
  const conflicting = [...text]
  conflicting[4] = conflicting[4].replace('15 May', '16 May')
  assert.throws(() => readArchivedNotice(archivedPDF(conflicting), row, archiveClock), /application dates disagree/)
  assert.deepEqual(readBoard(html.replace(MANSHARAMPURA_NOTICE, MANSHARAMPURA_NOTICE.replace('09052025', '10052025')), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL requires the published Bengaluru English and Hindi schedules to agree', async () => {
  const id = 'GAIL/Bengaluru/Part time/Doctor/2025'
  const englishURL = 'https://www.gailonline.com/careers/currentOpnning/Bengaluru-english.pdf'
  const hindiURL = 'https://www.gailonline.com/careers/currentOpnning/Bengaluru-hindi.pdf'
  const applicationURL = 'https://www.gailonline.com/careers/currentOpnning/Application_format.pdf'
  const card = archivedCard(id, consultantTitle + ' AT GAIL, BENGALURU', '10.03.2025',
    '<a href="' + englishURL + '">Detailed Advertisement English Bengaluru (65 KB)</a>' +
    '<a href="' + hindiURL + '">Detailed Advertisement Hindi Bengaluru</a>' +
    '<a href="' + applicationURL + '">Application Format</a>')
  const html = archivePage([card])
  const english = [consultantHeader(id) + 'Walk-In-Interview shall be organized on 21.03.2025 for the Post of Part Time MEDICAL CONSULTANT ' +
    'at GAIL, Bengaluru, 2nd Floor, Kodigehalli Main Road, Sahakar Nagar, Bengaluru – 560092.',
    'Bring your application during Walk-in Interview on 21.03.2025 from 1100 to 1600 Hours.']
  const hindi = ['गेल बेंगलुरु – 560092 में साक्षात्कार 21.03.2025 को होगा।', '21.03.2025 को 1100 बजे से 1600 बजे तक साक्षात्कार।']
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, englishURL, hindiURL].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : url),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const parsePdf = async body => archivedPDF(String(body) === englishURL ? english : hindi)
  const jobs = await collectNativeNotices({ transport, parsePdf, now: () => archiveClock })
  assert.deepEqual(reads, [BOARD, englishURL, hindiURL, BOARD])
  const [fact] = jobs.nativeCollectionEvidence.archivedNoticeClosures
  assert.equal(fact.nativeFacts.nativeReportingEndsAt, '2025-03-21T10:30:00.000Z')
  assert.equal(fact.nativeFacts.nativeTranslationURL, hindiURL)
  const [row] = readBoard(html, archiveClock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(archivedPDF(english), row, archiveClock,
    archivedPDF([hindi[0], hindi[1].replace('1600', '1700')])), /schedules disagree/)
  assert.deepEqual(readBoard(html.replace('Detailed Advertisement Hindi Bengaluru', 'Other language'), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL reconciles an earlier GATE closing date with the later card for the same cycle', () => {
  const id = 'GAIL/OPEN/ET/2/2025', successor = 'GAIL/OPEN/ET/2A/2025'
  const title = 'CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE THROUGH GATE-2026'
  const older = archivedCard(id, title, '30.09.2025', consultantDetail)
  const later = archivedCard(successor, title, '20.02.2026', '<p>Last Date: 18.03.2026</p>' + consultantDetail)
  const after = readBoard(archivePage([older, later]), archiveClock)
  const [row] = after.archivedNoticeCandidates
  assert.deepEqual(after.elapsedBoardDeadlines.map(card => card.id), [successor])
  const text = Array.from({ length: 7 }, (_, i) => `Page ${i + 1} of 7 Terms of the GAIL recruitment notice`)
  text[0] = 'Page 1 of 7 GAIL (India) Limited (A Government of India Undertaking) ' + title
  text[5] += ' 10. IMPORTANT DATES 1 Opening of GAIL website for online submission of application by candidates ' +
    'indicating GATE-2026 Registration Number 17 th February 2026 (1100 Hrs onwards) ' +
    '2 Last date for submission of online application in GAIL by candidates 18 th March 2026 (Till 1800 Hrs)'
  text[6] += ' Advt. No.: ' + id
  const fact = readArchivedNotice(archivedPDF(text), row, archiveClock)
  assert.equal(fact.nativeFacts.successorNotice.id, successor)
  assert.equal(fact.nativeFacts.applicationWindow.closesAt, '2026-03-18T12:30:00.000Z')
  assert.deepEqual(readBoard(archivePage([older, later.replace(successor, 'GAIL/OPEN/ET/3A/2025')]), archiveClock).archivedNoticeCandidates, [])
  const conflicting = {...row, gateSuccessor:{...row.gateSuccessor,advertisedLastDate:{iso:'2026-03-19T00:00:00.000Z'}}}
  assert.throws(() => readArchivedNotice(archivedPDF(text), conflicting, archiveClock), /deadlines disagree/)
})

test('GAIL preserves day precision for earlier GATE advertisements that omit the closing time', () => {
  const id = 'GAIL/OPEN/ET/4/2021'
  const title = 'CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE'
  const earlier = archivedCard(id, title + ' - 2022', '08.09.2021', consultantDetail)
  const later = archivedCard('GAIL/OPEN/ET/4A/2021', title + ' 2022', '14.02.2022',
    '<p>Last Date: 16.03.2022</p>' + consultantDetail)
  const [row] = readBoard(archivePage([earlier, later]), archiveClock).archivedNoticeCandidates
  const pages = Array.from({ length: 12 }, (_, i) => 'Page ' + (i + 1) + ' of 12 Terms of recruitment.')
  pages[0] += ' GAIL (INDIA) LIMITED (A Government of India Undertaking) ' + title
  pages[10] += ' 10 IMPORTANT DATES FOR GATE-2022 Activity Date FOR GAIL ' +
    '1 Opening of GAIL website for online submission of application by candidates indicating GATE-2022 Registration Number 15 th February 2022 ' +
    '2 Last date for submission of online application in GAIL by candidates 16 th March 2022'
  pages[11] += ' Advt. No.: ' + id
  const pdf = archivedPDF(pages)
  assert.throws(() => readArchivedNotice(pdf, row, '2022-03-16T18:29:59Z'), /still current/)
  const { applicationWindow } = readArchivedNotice(pdf, row, archiveClock).nativeFacts
  assert.equal(applicationWindow.openingDay.iso, '2022-02-15T00:00:00.000Z')
  assert.equal(applicationWindow.closesAt, null)
  assert.equal(applicationWindow.localDeadlineDayEndedAt, '2022-03-16T18:30:00.000Z')
  const [conflicting] = readBoard(archivePage([earlier, later.replace('16.03.2022', '17.03.2022')]), archiveClock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(pdf, conflicting, archiveClock), /deadlines disagree/)
})

test('GAIL reconciles the original application schedule in a longer online recruitment PDF', async () => {
  const id = 'GAIL/OPEN/SRD/3/2022'
  const title = 'SPECIAL RECRUITMENT DRIVE FOR SC/ST/OBC (NCL)/PwBD CANDIDATES IN VARIOUS DISCIPLINES'
  const detailURL = 'https://www.gailonline.com/careers/currentOpnning/Recruitment.pdf'
  const card = archivedCard(id, title, '16.09.2022', '<a href="' + detailURL + '">Detailed Advertisement PDF (571 KB)</a>')
  const syllabus = '<div class="vacancy-card"><h3>Syllabus for Computer Based Written Test</h3><p>ADVERTISEMENT NO: ' + id + '</p></div>'
  const html = archivePage([syllabus, card])
  const text = Array.from({ length: 28 }, (_, index) => 'Page ' + (index + 1) + ' of 28 Terms of recruitment.')
  text[0] = 'Page 1 of 28 GAIL (INDIA) LIMITED ' + title.replace('SC/ST/OBC', 'SC/ ST/ OBC')
  text[27] += ' 12. IMPORTANT DATES Sl. No. Activity Date 1 Commencement of On-Line registration of application by candidates ' +
    '16.09.2022 (from 1100 hrs. onwards) 2 Last date for on-line registration & submission of application by candidates ' +
    '15.10.2022 (upto 1800 hrs.) 13. IMPORTANT INSTRUCTIONS ADVT: ' + id
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, detailURL].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, now: () => archiveClock, parsePdf: async (_, { maxPages }) => {
    assert.equal(maxPages, 28)
    return archivedPDF(text)
  } })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  const evidence = jobs.nativeCollectionEvidence
  assert.equal(evidence.nativeNoticeInventory.nonVacancyNoticeCards, 1)
  assert.equal(evidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  assert.equal(evidence.archivedMedicalClosures.length, 0)
  assert.equal(evidence.archivedNoticeClosures[0].nativeFacts.applicationWindow.closesAt, '2022-10-15T12:30:00.000Z')
  const [row] = readBoard(html, archiveClock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(archivedPDF(text.slice(0, -1)), row, archiveClock), /Complete archive notice text/)
  const altered = text.map(page => page.replace('ADVT: ' + id, 'ADVT: GAIL/OPEN/SRD/4/2022'))
  assert.throws(() => readArchivedNotice(archivedPDF(altered), row, archiveClock), /requisition/)
  assert.deepEqual(readBoard(archivePage([card, card]), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL checks the GATE age-limit corrigendum and reconciles the original deadline hours', () => {
  const originalId = 'GAIL/OPEN/ET/1/2020'
  const successorId = 'GAIL/OPEN/ET/1A/2020'
  const title = 'CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE 2021'
  const correctionURL = 'https://www.gailonline.com/careers/currentOpnning/GATE%20Corrigendum%202021.pdf'
  const original = archivedCard(originalId, title, '26.09.2020',
    '<a href="' + GATE_2021_ADVERTISEMENT + '">Detailed Advertisement PDF (911 KB)</a>' +
    '<a href="' + correctionURL + '">Corrigendum</a>')
  const successor = archivedCard(successorId, title, '15.02.2021', '<p>Last Date: 16.03.2021</p>' + consultantDetail)
  const [row] = readBoard(archivePage([original, successor]), archiveClock).archivedNoticeCandidates
  const text = Array.from({ length: 11 }, (_, index) => 'Page ' + (index + 1) + ' of 11 Terms of recruitment.')
  text[0] += ' GAIL (INDIA) LIMITED (A Government of India Undertaking) CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE'
  text[7] += ' Submit the online application from 1100 hrs on 15.02.2021 till 1800 hrs on 16.03.2021.'
  text[10] += ' 10 IMPORTANT DATES FOR GATE-2021 Sl No Activity Date FOR GAIL ' +
    '1 Opening of GAIL website for online submission of application by candidates indicating GATE-2021 Registration Number 15.02.2021 ' +
    '2 Last date for submission of online application in GAIL by candidates 16.03.2021 For detailed information see the careers site. Advt. No.: ' + originalId
  const correction = 'GAIL (India) Limited (A Government of India Undertaking) RECRUITMENT ADVERTISEMENT CORRIGENDUM ' +
    'Reference Detailed Advertisement No. ' + originalId +
    ' hosted on GAIL website on 26.09.2020 with regard to CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE in GAIL. ' +
    'Clause No. 4.1 of the aforesaid advertisement has been partially modified as under: ' +
    '"The upper age limit is 26 years as on 16.03.2021 for the post of Executive Trainee in all disciplines." ' +
    'Other terms & conditions of the Detailed Advertisement No. ' + originalId + ' remain unaltered. Regd. Office: GAIL Bhawan.'
  const originalPDF = archivedPDF(text)
  const correctionPDF = archivedPDF([correction])
  const nativeFacts = readArchivedNotice(originalPDF, row, archiveClock, correctionPDF).nativeFacts
  assert.equal(nativeFacts.successorNotice.id, successorId)
  assert.equal(nativeFacts.applicationWindow.closesAt, '2021-03-16T12:30:00.000Z')
  assert.equal(nativeFacts.corrigendumURL, correctionURL)
  const differentDay = text.map(page => page.replace('till 1800 hrs on 16.03.2021', 'till 1800 hrs on 17.03.2021'))
  assert.throws(() => readArchivedNotice(archivedPDF(differentDay), row, archiveClock, correctionPDF), /instructions and schedule disagree/)
  assert.throws(() => readArchivedNotice(originalPDF, row, archiveClock,
    archivedPDF([correction.replace('remain unaltered.', 'remain unaltered. Application deadline extended.')])), /corrigendum does not confirm/)
  assert.deepEqual(readBoard(archivePage([original.replace('GATE%20Corrigendum%202021.pdf', 'LaterCorrection.pdf'), successor]), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL verifies the schedules of unnumbered notices without assigning a requisition number', async () => {
  const walkIn = 'https://www.gailonline.com/careers/currentOpnning/G%20KONDURU%20AMA%20ADVT%20ENG%20DETAILED.pdf'
  const application = 'https://www.gailonline.com/careers/currentOpnning/Retired_Revenue_personal_AD_approved_format_May_2020_Eng.pdf'
  const card = (title, postedDate, url) => '<div class="vacancy-card"><h3>' + title + '</h3><p>Post Date: ' + postedDate +
    '</p><a href="' + url + '">Brief Advertisement PDF (83 KB)</a></div>'
  const visiting = card('Walk-In interview for Visiting Doctor at G. Konduru, Vijayawada, Krishna District', '11.06.2020', walkIn)
  const retired = card('Requirement of Retired Revenue Personnel', '05.05.2020', application)
  const html = archivePage([visiting, retired])
  const visitingPDF = archivedPDF([
    'GAIL (INDIA) LIMITED requires a Part-Time Medical Consultant (Visiting Doctor) for its LPG Booster station at G. Konduru, Vijayawada, Krishna District. ' +
      'Interested applicants may walk-in for interview to be held at GAIL (India) Limited, LPG Booster Station, G Konduru, Vijayawada, Krishna Dist., ' +
      'from 1000 hrs to 1300 hrs on 17.06.2020 for consideration.',
  ])
  const retiredPDF = archivedPDF([
    'GAIL (lndia) Limited A Government of lndia enterprise Requirement of Retired Revenue Personnel (Amended Advertisement) ' +
      'Send the completed form to GAIL (lndia) Limited, Vijaipur: 473112, District: Guna, Madhya Pradesh, so as to reach on or before 06.06.2020.',
    'Application for engagement of retired revenue personnel.',
  ])
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, walkIn, application].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : url),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, now: () => archiveClock,
    parsePdf: async body => String(body) === walkIn ? visitingPDF : retiredPDF })
  assert.deepEqual(reads, [BOARD, walkIn, application, BOARD])
  const [doctor, revenue] = jobs.nativeCollectionEvidence.archivedNoticeClosures
  assert.equal(doctor.nativeFacts.nativeRequisitionID, null)
  assert.equal(doctor.nativeFacts.nativeReportingEndsAt, '2020-06-17T07:30:00.000Z')
  assert.equal(revenue.nativeFacts.nativeRequisitionID, null)
  assert.equal(revenue.nativeFacts.applicationWindow.closesAt, null)
  assert.equal(revenue.nativeFacts.applicationWindow.localDeadlineDayEndedAt, '2020-06-06T18:30:00.000Z')
  assert.deepEqual(jobs.nativeCollectionEvidence.archivedMedicalClosures.map(row => row.id), [walkIn])
  const [doctorRow] = readBoard(html, archiveClock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(visitingPDF, doctorRow, '2020-06-17T07:29:59Z'), /still current/)
  assert.deepEqual(readBoard(archivePage([visiting, visiting]), archiveClock).archivedNoticeCandidates, [])
  assert.deepEqual(readBoard(archivePage([retired.replace(application, walkIn)]), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL matches PESB director advertisements by role and advertisement number', () => {
  const id = '37/2020'
  const title = 'Selection for the post of Director (BD), GAIL (India) Limited'
  const card = archivedCard(id, title, '11.03.2020', consultantDetail)
  const [row] = readBoard(archivePage([card]), archiveClock).archivedNoticeCandidates
  const first = 'No. : 7/17/2020-PESB GAIL (India) Limited Advt.No. - 37/2020 Dated : 04/03/2020 ' +
    'Director(Business Development) 15/02/2020 Schedule A'
  const deadline = 'Last time/date of receipt of complete application duly forwarded to PESB is by 15.00 hours on 27/04/2020 . ' +
    'No application shall be entertained after the deadline.'
  const pdf = header => archivedPDF([header, 'Qualifications', 'Application instructions', deadline, 'Public Enterprises Selection Board'])
  const fact = readArchivedNotice(pdf(first), row, archiveClock)
  assert.equal(fact.nativeFacts.nativePESBFileNumber, '7/17/2020-PESB')
  assert.equal(fact.nativeFacts.applicationWindow.closesAt, '2020-04-27T09:30:00.000Z')
  assert.throws(() => readArchivedNotice(pdf(first.replace('37/2020', '38/2020')), row, archiveClock), /identity/)
  assert.throws(() => readArchivedNotice(pdf(first.replace('Business Development', 'Human Resources')), row, archiveClock), /identity/)
  const revised = card.replace('</div>', '<a href="/careers/currentOpnning/Updated.pdf">Corrigendum</a></div>')
  assert.deepEqual(readBoard(archivePage([revised]), archiveClock).archivedNoticeCandidates, [])
})

test('GAIL leaves the CMD deadline unqualified if the reviewed PESB corrigendum changes', async () => {
  const id = '6/14/2021-PESB'
  const detailURL = 'https://www.gailonline.com/careers/currentOpnning/MainAdvertisementCMDGAIL.pdf'
  const corrigendumURL = 'https://www.gailonline.com/careers/currentOpnning/CMDGAILcorrigendum.pdf'
  const html = archivePage([archivedCard(id, 'SELECTION FOR THE POST OF CMD, GAIL (INDIA) LIMITED', '25.01.2022',
    '<a href="' + detailURL + '">Brief Advertisement PDF (174 KB)</a>' +
    '<a href="' + corrigendumURL + '">Corrigendum</a><p>Last Date: 31.03.2022 (1500 hrs)</p>')])
  const advertisement = archivedPDF([
    'Advt.No. - 10/2022 No. : 6/14/2021-PESB Dated : 20/01/2022 GAIL (India) Limited Chairman & Managing Director 01/09/2022 Schedule A',
    'Qualifications', 'Application instructions',
    'Last time/date of receipt of complete application duly forwarded to PESB is by 15.00 hours on 31/03/2022. ' +
      'No application shall be entertained after the deadline.',
    'Public Enterprises Selection Board',
  ])
  const transport = async url => {
    assert.ok([BOARD, detailURL, corrigendumURL].includes(url))
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : url),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const parsePdf = async body => String(body) === corrigendumURL ? archivedPDF(['']) : advertisement
  await assert.rejects(collectNativeNotices({ transport, parsePdf, now: () => archiveClock }), error => {
    assert.equal(error.code, 'NATIVE_GAIL_INCOMPLETE')
    assert.match(error.nativeEvidence.archiveReviewFailures[0].message, /corrigendum needs review/)
    assert.equal(error.nativeEvidence.nativeNoticeInventory.ageExcludedNoticeCards, 1)
    return true
  })
})

test('GAIL counts a revised archived deadline only when both original documents agree', async () => {
  const id = 'GAIL/OPEN/MISC/6/2018'
  const detailURL = 'https://www.gailonline.com/careers/currentOpnning/2018-revised.pdf'
  const corrigendumURL = 'https://www.gailonline.com/careers/currentOpnning/2018-corrigendum.pdf'
  const html = archivePage([archivedCard(id, 'CAREER OPPORTUNITIES IN VARIOUS DISCIPLINES', '12.12.2018',
    '<p>Last Date: 15.01.2019</p><a href="' + detailURL + '">Revised Detailed Advertisement</a>' +
    '<a href="' + corrigendumURL + '">Corrigendum</a>')])
  const text = ['GAIL (INDIA) LIMITED', ...Array(17).fill('Terms of the recruitment advertisement'),
    '11.19 IMPORTANT DATES # Activity Date 1 Commencement of On-Line registration of application by candidates 12.12.2018 (11.00 hrs.) ' +
      '2 Last date for on-line registration of application by candidates 15.01.2019 (18.00 hrs.) 12. IMPORTANT INSTRUCTIONS ADVT:' + id]
  const correction = 'GAIL (India) Limited RECRUITMENT ADVERTISEMENT CORRIGENDUM Reference Detailed Advertisement No. ' + id +
    ' hosted on GAIL website on 12.12.2018. The last date for filling up the online application form has been further extended up to 1800 hrs on 15.01.2019.'
  const clock = '2026-12-30T00:00:00Z'
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, detailURL, corrigendumURL].includes(url))
    reads.push(url)
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? html : url),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const parsePdf = async (body, { maxPages }) => {
    if (String(body) === detailURL) {
      assert.equal(maxPages, 20)
      return archivedPDF(text)
    }
    assert.equal(String(body), corrigendumURL)
    return archivedPDF([correction])
  }
  const jobs = await collectNativeNotices({ transport, parsePdf, now: () => clock })
  assert.deepEqual(reads, [BOARD, detailURL, corrigendumURL, BOARD])
  assert.deepEqual(jobs.nativeCollectionEvidence.elapsedBoardDeadlines, [])
  assert.equal(jobs.nativeCollectionEvidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  const [fact] = jobs.nativeCollectionEvidence.archivedNoticeClosures
  assert.equal(fact.id, id)
  assert.equal(fact.nativeFacts.corrigendumURL, corrigendumURL)
  assert.equal(fact.nativeFacts.applicationWindow.closesAt, '2019-01-15T12:30:00.000Z')
  const [row] = readBoard(html, clock).archivedNoticeCandidates
  assert.throws(() => readArchivedNotice(archivedPDF(text), row, clock,
    archivedPDF([correction.replace('1800 hrs', '1700 hrs')])), /different deadlines/)
  const uncorroborated = readBoard(html.replace('>Corrigendum<', '>Application Form<'), clock)
  assert.deepEqual(uncorroborated.archivedNoticeCandidates, [])
  assert.deepEqual(uncorroborated.elapsedBoardDeadlines, [])
})

test('GAIL reads a detailed DOCX and retains the source posting day and unknown closing time', async () => {
  const { reads, transport } = await makeDocxTransport()
  const jobs = await collectNativeNotices({ transport, now: () => '2026-12-24T07:00:00Z' })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].city, 'Ranchi')
  assert.equal(jobs[0].postingDate, '2026-12-12T00:00:00.000Z')
  assert.equal(jobs[0].closingDate, null)
  assert.equal(jobs[0].nativeFacts.nativeApplicationFormURL, formURL)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('GAIL excludes a DOCX interview once the advertised local day ends', async () => {
  const { reads, transport } = await makeDocxTransport()
  const jobs = await collectNativeNotices({ transport, now: () => '2026-12-28T18:30:00Z' })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.exclusions[0].kind, 'walk-in-day-ended')
  assert.deepEqual(jobs.nativeCollectionEvidence.failures, [])
  assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches, true)
  assert.equal(jobs.nativeCollectionEvidence.verifiedZeroInventory, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).pagesFetched, 3)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('GAIL excludes a Vijaipur notice only after both reporting days end', () => {
  const row = { id: 'GAIL/VIJP/MED/CONSUL/2/2026', title: 'ENGAGEMENT OF MEDICAL CONSULTANTS ON TEMPORARY TENURE BASIS',
    postedDate: { iso: '2026-12-12T00:00:00.000Z' } }
  const pdf = { pages: Array.from({ length: 8 }, (_, i) => ({
    page: i + 1, text: 'GAIL (INDIA) LIMITED\nPage: ' + (i + 1) + '\nNotice section\n',
  })) }
  pdf.pages[4].text += 'GAIL Hospital, Vijaipur , District - Guna – 473 112 (Madhya Pradesh)'
  pdf.pages[7].text += '10.15 IMPORTANT DATES # Activity Date 1 Walk in Interview for SDMO/GDMO Dec 21, 2026 (10.00 hrs.) ' +
    '2 Walk in Interview for Medical Consultants-Part Time Dec 22, 2026 (10.00 hrs.) 10.16 ADVT: ' + row.id
  assert.throws(() => readMedicalNotice(pdf, row, '2026-12-22T18:29:00Z'), /upcoming walk-in date/)
  const result = readMedicalNotice(pdf, row, '2026-12-22T18:30:00Z')
  assert.equal(result.kind, 'walk-in-days-ended')
  assert.equal(result.nativeFacts.nativeWalkInDates.length, 2)
})

const gateDisciplines = ['Chemical', 'Instrumentation', 'Electrical', 'Mechanical']
const gateTitle = cycle => `CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE THROUGH GATE‐${cycle}`
const advance = { id: 'GAIL/OPEN/ET/1/2026', title: gateTitle(2027), posted: '01.09.2026',
  url: 'https://www.gailonline.com/careers/currentOpnning/GATE-2027-1st-Advertisement.pdf' }
const detailed = { id: 'GAIL/OPEN/ET/2A/2025', title: gateTitle(2026), posted: '20.02.2026', lastDate: '18.03.2026',
  url: 'https://www.gailonline.com/careers/currentOpnning/GATE-2026-Detailed-Advertisement.pdf' }

function gateBoard(...notices) {
  const cards = notices.map(notice => `<div class="vacancy-card"><h3>${notice.title}</h3>` +
    `<p>ADVERTISEMENT NO: ${notice.id}</p><p>Post Date: ${notice.posted}</p>` +
    (notice.lastDate ? `<p>Last Date: ${notice.lastDate} (18:00 Hrs onwards)</p>` : '') +
    `<a href="${notice.url}">Detailed Advertisement</a>${notice.extraLink ?? ''}</div>`).join('')
  return '<title>GAIL India Limited</title><script>const careerData = {current: `' + cards + '`, events: ""}</script>'
}

function gateAdvertisement({ notice, cycle, preview, firstDay, signedDate, vacancyTable }) {
  const employer = 'GAIL (India) Limited (A Government of India Undertaking)'
  const stage = preview ? `GAIL will publish a subsequent advertisement in February ${cycle}.`
    : `GAIL invites applications in the Executive cadre by using GATE‐${cycle} marks.`
  const opening = preview ? 'GAIL website' : 'portal on GAIL’s website'
  return { pages: [
    { page: 1, text: `Page 1 of 2 ${employer} ${notice.title} ${stage} Table‐I Sl. No. ${vacancyTable}` },
    { page: 2, text: `Page 2 of 2 7. IMPORTANT DATES 1 Opening of ${opening} for online submission of application ` +
      `by candidates indicating GATE‐${cycle} Registration Number ${firstDay} February, ${cycle} (1100 Hrs onwards) ` +
      `2 Last date for submission of online application in GAIL by candidates 18 th March, ${cycle} (Till 1800 Hrs) ` +
      `Advt. No.: ${notice.id} Date :${signedDate}` },
  ] }
}

test('GAIL reviews an older advance notice and holds it even during the proposed application window', async () => {
  const vacancyTable = gateDisciplines.map((discipline, index) =>
    `${index + 1} Executive Trainee (${discipline}) Bachelor Degree in Engineering in ${discipline} Category B : HH`).join(' ')
  const pdf = gateAdvertisement({ notice: advance, cycle: 2027, preview: true, firstDay: '17 th',
    signedDate: '01 st September 2026', vacancyTable })

  for (const [clock, state] of [['2026-12-30T09:00:00Z', 'scheduled'], ['2027-02-17T05:30:00Z', 'open']]) {
    const reads = []
    const transport = async url => {
      assert.ok([BOARD, advance.url].includes(url))
      reads.push(url)
      return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? gateBoard(advance) : 'native PDF'),
        headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
    }
    const jobs = await collectNativeNotices({ transport, parsePdf: async () => pdf, now: () => clock })
    assert.deepEqual(reads, [BOARD, advance.url, BOARD])
    assert.equal(jobs.length, 0)
    const evidence = jobs.nativeCollectionEvidence
    assert.equal(evidence.nativeNoticeInventory.recentNoticeCards, 0)
    assert.equal(evidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
    assert.equal(evidence.nativeNoticeInventory.olderApplicationNoticeCards, 1)
    assert.equal(evidence.closingInventoryMatches, true)
    assert.deepEqual(evidence.failures, [])
    const [notice] = evidence.exclusions
    assert.equal(notice.kind, 'advance-recruitment-notice')
    assert.equal(notice.nativeFacts.nativeAdvertisementURL, advance.url)
    assert.equal(notice.nativeFacts.nativePostedDate.iso, '2026-09-01T00:00:00.000Z')
    assert.deepEqual(notice.nativeFacts.applicationWindow, { opensAt: '2027-02-17T05:30:00.000Z',
      closesAt: '2027-03-18T12:30:00.000Z', timezone: 'Asia/Kolkata', state })
    assert.deepEqual(notice.nativeFacts.disciplines.map(role => role.discipline), gateDisciplines)
    assert.ok(notice.nativeFacts.disciplines.every(role => role.minimumQualification && role.nativeVacancyCount === null))
    assert.equal(notice.nativeFacts.nativeVacancyCount, null)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  }
})

test('GAIL follows the later deadline card from a GATE cycle until the advertised local day ends', () => {
  const newer = { ...detailed, id: 'GAIL/OPEN/ET/1A/2026', title: gateTitle(2027),
    posted: '16.02.2027', lastDate: '18.04.2027' }
  const html = gateBoard(advance, newer)
  const active = readBoard(html, '2027-04-18T18:29:59Z')
  assert.deepEqual(active.candidates.map(notice => notice.id), [newer.id])
  assert.equal(active.nativeNoticeInventory.recentNoticeCards, 0)
  assert.equal(active.nativeNoticeInventory.ageExcludedNoticeCards, 1)
  const closed = readBoard(html, '2027-04-18T18:30:00Z')
  assert.deepEqual(closed.candidates, [])
  assert.equal(closed.nativeNoticeInventory.ageExcludedNoticeCards, 1)
  assert.equal(closed.nativeNoticeInventory.olderElapsedBoardDeadlineNoticeCards, 1)
  assert.deepEqual(closed.elapsedBoardDeadlines.map(row => [row.id, row.localDeadlineDayEndedAt]),
    [[newer.id, '2027-04-18T18:30:00.000Z']])
})

test('GAIL leaves older dates unresolved when a card has a corrigendum or its ID appears again', () => {
  const revision = { ...detailed, id: 'GAIL/OPEN/ET/3/2025',
    extraLink: '<a href="/careers/currentOpnning/update.pdf">Corrigendum</a>' }
  const copy = { ...detailed, id: detailed.id.toLowerCase() }
  const listing = readBoard(gateBoard(detailed, revision, copy), '2026-12-30T09:00:00Z')
  assert.deepEqual(listing.elapsedBoardDeadlines, [])
  assert.equal(listing.nativeNoticeInventory.ageExcludedNoticeCards, 3)
})

test('GAIL reconciles detailed GATE counts and holds a role without a specific worksite', () => {
  const vacancyRows = ['8 1 4 2 2 17', '9 2 6 3 1 21', '7 1 5 3 0 16', '8 1 3 4 0 16']
  const vacancyTable = gateDisciplines.map((discipline, index) =>
    `${index + 1} Post Name: Executive Trainee (${discipline}) Grade: E2 Pay Scale: ₹ 60,000‐180,000/‐ ` +
    vacancyRows[index] + ' Category B : HH').join(' ') + ' TOTAL 32 5 18 12 3 70 Out of the above 70 vacancies'
  const pdf = gateAdvertisement({ notice: detailed, cycle: 2026, firstDay: '20 nd', signedDate: '-20.02.2026', vacancyTable })
  const clock = '2026-03-18T12:29:59Z'
  const [row] = readBoard(gateBoard(detailed), clock).candidates
  const open = readGateRecruitmentNotice(pdf, row, clock)
  assert.equal(open.kind, 'online-application-worksite-unqualified')
  assert.equal(open.nativeFacts.nativeVacancyCount, 70)
  assert.deepEqual(open.nativeFacts.disciplines.map(role => role.nativeVacancyCount), [17, 21, 16, 16])
  assert.equal(readGateRecruitmentNotice(pdf, row, '2026-03-18T12:30:00Z').kind, 'online-application-window-ended')

  const [wrongDate] = readBoard(gateBoard({ ...detailed, lastDate: '19.03.2026' }), clock).candidates
  assert.throws(() => readGateRecruitmentNotice(pdf, wrongDate, clock), /deadlines disagree/)
  pdf.pages[0].text = pdf.pages[0].text.replace('Out of the above 70', 'Out of the above 71')
  assert.throws(() => readGateRecruitmentNotice(pdf, row, clock), /vacancy total does not reconcile/)
})
