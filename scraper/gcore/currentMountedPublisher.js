import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const origin = 'https://gcore.com'
const cases = {
  careers: { path: '/careers', mains: ['/main-57ARQHSV.js', '/main-VWI64FL4.js'], title: 'Careers at Gcore | Join Our Global Technology Team' },
  positions: { path: '/open-positions', mains: ['/main-VWI64FL4.js'], title: 'Gcore Careers | Explore Open Positions' },
}
const vacancyApi = 'https://api.smartrecruiters.com'
const postingOrigin = 'https://jobs.smartrecruiters.com'
const environment = 'chunk-5HFJVKRP.js'
const programs = [
  ['main-VWI64FL4.js', 'a0b779bbaaefcbb48ccb89b37f40dc340b4f161ca33494c83adf30e0bcb5fc20'],
  ['chunk-6OPOOPL7.js', '6929fd75dfeb9545547ea364fbace94b0c3a37e4bc1f48119fece39fe464f1df'],
  ['chunk-GINNB3XG.js', 'b3190c43bc0b5fc2cdbc91e1112f25ad5ab1071a98e9a1c8392281dbae04bfb1'],
  ['chunk-ABN7VK4W.js', '452ba7a1d89de9f228a334860f81f618bd3303fe15f57b972debc1d2596133df'],
  ['chunk-RPZLUBST.js', '9dcca0f4b58f066609e9adfca7f8b87b92c52803fff36009ecbb9aa2222c3ab9'],
  ['chunk-FR2DQ7BS.js', '6f799e7f71e717ace79854eb6613740763cc9a6d20fbe7d11728184ff76ce75d'],
  ['chunk-WZTB4YCK.js', 'a98b81f6c760811a8208b0cf6374d144ca0c33f63cb3ab66313c985911a3a9b1'],
  [environment, '9a522cb482523c523a9fbfec9c643f88bf06387169cf7bdead921f10bd825401'],
]

const declaredMain = (node, paths) => node.tag === 'script' && node.attrs.type === 'module'
  && paths.some(path => node.attrs.src === path || node.attrs.src === path.slice(1)) && !Object.hasOwn(node.attrs, 'nomodule')

export const hasMountedCareersProfile = html => readNativeDocument(html).nodes(node => declaredMain(node, cases.careers.mains)).length > 0

function verifyPage(html, page, requireProof) {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src)
  const bases = document.nodes(node => node.tag === 'base')
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = activeHead(html).titles
  requireProof(titles.length === 1 && titles[0] === page.title && canonical.length === 1 && canonical[0].attrs.href === origin + page.path
    && bases.length === 1 && bases[0].attrs.href === '/' && Object.keys(bases[0].attrs).length === 1
    && scripts.length === 1 && declaredMain(scripts[0], page.mains), 'current careers page identity or module declaration changed')
  return document
}

function verifyVacancyEnvironment(document, requireProof) {
  const config = document.nodes(node => node.tag === 'script' && !node.attrs.src && node.raw?.includes('__GC_CONFIG__'))
  requireProof(config.length === 1 && [undefined, 'text/javascript', 'application/javascript'].includes(config[0].attrs.type),
    'current vacancy configuration declaration changed')
  const assignments = []
  function visit(node) {
    if (typeof node?.type !== 'string') return
    if (node.type === 'AssignmentExpression' && (node.left.property?.name ?? node.left.property?.value) === '__GC_CONFIG__') assignments.push(node)
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit)
      else if (value?.type) visit(value)
    }
  }
  let program
  try {
    program = parse(config[0].raw, { ecmaVersion: 'latest' })
  } catch {
    requireProof(false, 'current vacancy configuration contains invalid JavaScript')
  }
  visit(program)
  const data = assignments[0]?.right
  requireProof(assignments.length === 1 && assignments[0].operator === '=' && data?.type === 'ObjectExpression'
    && data.properties.every(property => property.type === 'Property' && property.kind === 'init' && !property.computed),
  'current vacancy configuration must be a single assigned object')
  for (const [key, endpoint] of [['smartRecruitersApiUrl', vacancyApi], ['smartRecruitersJobsUrl', postingOrigin]]) {
    const matches = data.properties.filter(property => (property.key.name ?? property.key.value) === key)
    const value = matches[0]?.value
    requireProof(matches.length === 1 && value?.type === 'Literal' && (value.value === endpoint || value.value === endpoint + '/'),
      'current vacancy configuration changed its public endpoint')
  }
}

export async function verifyMountedCareersPublisher({ official, page, readPage, requireProof }) {
  verifyPage(official, cases.careers, requireProof)
  verifyVacancyEnvironment(verifyPage(page.body, cases.positions, requireProof), requireProof)
  const resources = []
  for (const [filename, expected] of programs) {
    const url = origin + '/' + filename
    const response = await readPage(url)
    requireProof(response?.status === 200 && response.url === url && /^(?:application|text)\/javascript\b/i.test(response.contentType ?? '')
      && typeof response.body === 'string' && Buffer.byteLength(response.body) <= 4000000, 'current vacancy renderer response changed: ' + filename)
    const reviewed = filename === environment
      ? response.body.replace(/(googleMapsApiKey:\s*")[^"]+(?=")/g, '$1<redacted-public-map-key>') : response.body
    const sha256 = createHash('sha256').update(reviewed).digest('hex')
    requireProof(sha256 === expected, 'unreviewed current vacancy renderer: ' + filename)
    resources.push({ url, bytes: Buffer.byteLength(reviewed), sha256, status: response.status,
      ...(filename === environment ? { excludedUnrelatedField: 'googleMapsApiKey' } : {}) })
  }
  return { surface: origin + cases.positions.path, deploymentMain: cases.positions.mains[0], resources,
    declaredAPI: vacancyApi + '/v1/companies/Gcore/postings', declaredLimit: 100, nativeObservationOnly: true,
    nativeBoardDeclared: false, currentUIInventoryQualified: true, generalApplicationUsedAsAuthority: false,
    staticPreviewUsedAsVacancies: false }
}
