import {createHash} from 'node:crypto'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

export const PRESENTATION_URL = 'https://careerpagenetcore.lovable.app/'
export const BOARD_SCRIPT_URL = 'https://netcoreai.mynexthire.com/employer/ui/js/jobboard/careers.js'
const GLOBALS_URL = 'https://netcoreai.mynexthire.com/employer/ui/js/wow/wow-global-classes.js'
const ENCODER_URL = 'https://netcoreai.mynexthire.com/employer/ui/js/wowjsons/encoder.js'
const ENTRY_URL = PRESENTATION_URL + 'assets/index-q-Djt2Ye.js'
const ROUTE_URL = PRESENTATION_URL + 'assets/routes-rr1TnxQN.js'
const STYLES_URL = PRESENTATION_URL + 'assets/styles-CiWsseNz.css'
const profiles = new Map([
  [ENTRY_URL, '8adc572c6d9674b8ff640903db7d2e0f9f5a8c4de470a2523130521d36f71be1'],
  [ROUTE_URL, '8cb7fcd7d6710f78ee0fbdec133b78898bae860dacc245f00a9cd953390149e3'],
  [STYLES_URL, 'bad7ceec98f7ab26dca1694cd2f057d9031d9fb28eda3d6cb8a544a987488c43'],
  [GLOBALS_URL, '7d66e8fca26bcdefb63acfff34c9ed457946ff85075d855bffee8821f56ebbec'],
  [ENCODER_URL, '41a1af4ee0a42cad855b9bcd2215bb7686e5cd9f9af3fc06dfbc1593b219aa27'],
  [BOARD_SCRIPT_URL, '19e078b0f0328cf36adce43b62e3db3dcf624b8630349c3c3ab8668955c0bbf4'],
])
const nativeProfiles = new Map([
  [profiles.get(ENCODER_URL), { name: 'native-20261128', client: profiles.get(BOARD_SCRIPT_URL) }],
  ['bc535028f29f66d34b744894cb709099be52519bb83b5188fac1a1f4936f943e', {
    name: 'native-20261228', client: 'a95629d430160b246e4a7194f90bc1979e099df93230eeccb3d3342ce0ff90d5',
  }],
])
const presentationProfiles = [
  {
    name: 'current-20261128', entryUrl: ENTRY_URL, routeUrl: ROUTE_URL, stylesUrl: STYLES_URL,
    entrySha256: profiles.get(ENTRY_URL), routeSha256: profiles.get(ROUTE_URL), stylesSha256: profiles.get(STYLES_URL),
    categoryRoot: 'wr', component: 'kr',
  },
  {
    name: 'current-20261228', entryUrl: PRESENTATION_URL + 'assets/index-q_ZdnEq3.js',
    routeUrl: PRESENTATION_URL + 'assets/routes-DQOETEBu.js', stylesUrl: PRESENTATION_URL + 'assets/styles-B2ITUIUA.css',
    entrySha256: 'e97d983d98a9289c8b7effd89db12e78c924f6f60eb8a031684d42419e6a2afe',
    routeSha256: 'cd62f19848e36903d8eabaef8c1ed52d8eb8ae00a02bb8625f1bf1f4e065b54f',
    stylesSha256: 'b6ecdee045f69e81cbca9d7164a759c90fc9acd2ec248e8172e253f6841d5af3',
    categoryRoot: 'Dr', component: 'Mr',
  },
]
const requireContract = (condition, message) => { if (!condition) throw new Error('Netcore ' + message) }
const categories = ['customer_success', 'engineering', 'marketing', 'others', 'product', 'sales']
const executable = node => node.tag === 'script' && node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
  && ['', 'module', 'text/javascript', 'application/javascript'].includes((node.attrs.type || '').toLowerCase())
const declared = (doc, url, base, predicate = executable) => doc.nodes(node => {
  if (!predicate(node)) return false
  try { return new URL(node.attrs.src || node.attrs.href, base).href === url } catch { return false }
}).length === 1
const sha256 = body => createHash('sha256').update(body).digest('hex')
const checkedProgram = async (url, getPage, expected = profiles.get(url)) => {
  const body = await getPage(url)
  requireContract(sha256(body) === expected, url === BOARD_SCRIPT_URL
    ? 'complete public inventory contract changed materially' : 'complete public client/program contract changed: ' + url)
  return body
}

// This finite SSR/main/lazy-route/CSS profile establishes six current category
// observations. It does not establish corporate delegation or a complete UI:
// telemetry, decorative embeds and other browser dependencies remain unqualified.
export const verifyCurrentPresentation = async (html, getPage) => {
  const doc = readNativeDocument(html), titles = doc.nodes(node => node.tag === 'title').map(node => node.raw || '')
  requireContract(titles.length === 1 && /^Careers at Netcore\b/.test(titles[0].trim()), 'verified careers presentation handoff changed materially')
  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'roles')
  requireContract(sections.length === 1 && /Find Your Role/.test(doc.text(sections[0])), 'current presentation roles category handoff changed')
  const links = doc.nodes(node => node.tag === 'a' && /careers-list|job_category/.test(node.attrs.href || ''))
  const values = links.map(node => node.attrs.href).sort()
  requireContract(links.length === 6 && JSON.stringify(values) === JSON.stringify(categories.map(category => 'https://netcore.ai/careers-list?job_category=' + category).sort())
    && links.every(node => doc.nodes(candidate => candidate === node, sections[0]).length === 1), 'current presentation category handoff changed')
  const matches = presentationProfiles.filter(profile => declared(doc, profile.entryUrl, PRESENTATION_URL,
    node => executable(node) && node.attrs.type === 'module')
    && declared(doc, profile.stylesUrl, PRESENTATION_URL, node => node.tag === 'link' && node.attrs.rel === 'stylesheet'))
  requireContract(matches.length === 1, 'current presentation entry/styles handoff changed')
  const [profile] = matches
  const entry = await checkedProgram(profile.entryUrl, getPage, profile.entrySha256)
  const routeFile = new URL(profile.routeUrl).pathname.split('/').at(-1)
  requireContract(entry.includes('component:ol(()=>Wu(()=>import(`./' + routeFile + '`),[]),`component`)'), 'current presentation lazy route producer changed')
  const route = await checkedProgram(profile.routeUrl, getPage, profile.routeSha256)
  requireContract(route.includes(profile.categoryRoot + '=`https://netcore.ai/careers-list?job_category=`')
    && route.includes('href:`${' + profile.categoryRoot + '}${e.slug}`') && route.includes('export{' + profile.component + ' as component}')
    && categories.every(category => route.includes('slug:`' + category + '`')), 'current presentation category consumer changed')
  await checkedProgram(profile.stylesUrl, getPage, profile.stylesSha256)
  return profile.name
}

// Reviewed complete bodies bind the board origin -> netcoreai/prod/us1,
// public default context -> unfiltered list, and jd -> read-only detail POST.
// No downloaded code is executed; application/auth/activity consumers are unused.
export const verifyNativeReadPrograms = async (boardHtml, boardUrl, getPage, { includePublicationDates = false } = {}) => {
  const board = readNativeDocument(boardHtml)
  requireContract([GLOBALS_URL, ENCODER_URL, BOARD_SCRIPT_URL].every(url => declared(board, url, boardUrl)), 'verified public careers board handoff unavailable')
  const globals = await checkedProgram(GLOBALS_URL, getPage)
  requireContract(globals.includes('mnhServer.employerShortName = (mnhServer.host.split("."))[0]')
    && globals.includes('mnhServer.protocol = "https://" + mnhServer.host'), 'native origin producer contract changed')
  const encoder = await getPage(ENCODER_URL)
  const profile = nativeProfiles.get(sha256(encoder))
  requireContract(profile, 'complete public client/program contract changed: ' + ENCODER_URL)
  requireContract(encoder.includes('encoderFactory.getQStringObject = function(cvSource, pageType, reqId)')
    && encoder.includes('qStringContext.requester.code = ""') && encoder.includes('qStringContext.bufilter = -1'), 'native public context producer contract changed')
  const client = await checkedProgram(BOARD_SCRIPT_URL, getPage, profile.client)
  requireContract(client.includes('url: careersFactory.smaclifyUrl + "/careers/reqlist/get"')
    && client.includes('$scope.thePage.reqsListPageVars.reqList = response.data.reqDetailsBOList;')
    && client.includes('input.filterByBuId = $scope.basePage.basePageVars.qStringContext.bufilter;')
    && client.includes('pageType === "jd" ? careersFactory.getRequisitionV2(input)')
    && client.includes('url: `${baseUrl}/d17/careers/requisition/object`')
    && client.includes('url: careersFactory.smaclifyUrl + "/jobboard/details_by_shortname/get/" + clientShortName + "/"')
    && client.includes('let region = (inClientList).indexOf(csn) == -1 ? "us1" : "in1";'), 'complete public inventory contract changed materially')
  if (includePublicationDates) {
    requireContract(client.includes('url:  $mnh.protocol + "/ats/public-apis/v1/careers/job-posting-dates/list"')
      && client.includes('input.srcShortName =  "careers";')
      && client.includes('input.requisitionIdList = $scope.reqIdsList;')
      && client.includes('careersFactory.getReqIdsList(input)')
      && client.includes('response.data.data.careersJobPostingDatesList'), 'public publication dates program changed materially')
  }
  return profile.name
}
