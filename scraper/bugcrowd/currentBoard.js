import { parse } from 'acorn'
import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { explicitGreenhouseWorksites, feedPublicRow, reconcilePublicRows, runPairedGreenhouseRoster, rosterText } from '../../scraper-support/native-sources/declaredGreenhouse/pairedPublicRoster.js'

const CAREERS = 'https://www.bugcrowd.com/about/careers/'
const ROOT = 'https://boards-api.greenhouse.io/v1/boards/bugcrowd'
const DEPARTMENTS = ROOT + '/departments'
const FEED = ROOT + '/jobs?content=true'

function verifyPublisher(html, gap) {
  const doc = readNativeDocument(html)
  const scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|(?:text|application)\/javascript)$/i.test(node.attrs.type || '') && node.raw?.includes(ROOT))
  if (!isDeepStrictEqual(activeHead(html).titles, ['Careers | Bugcrowd']) || scripts.length !== 1
    || doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical' && node.attrs.href === CAREERS).length !== 1
    || doc.nodes(node => node.attrs.id === 'openings' && doc.hasClass(node, 'global-accordion-greenhouse')).length !== 1) {
    throw gap('the employer openings widget changed')
  }
  const declarations = []
  let requested = false
  const ast = parse(scripts[0].raw, { ecmaVersion: 'latest' })
  function visit(node) {
    if (!node || typeof node !== 'object') return
    if (node.type === 'VariableDeclarator' && node.id?.name === 'greenhouseUrl') {
      declarations.push(node.init?.type === 'Literal' ? node.init.value : null)
    }
    if (node.type === 'CallExpression' && node.callee?.object?.name === 'jQuery' && node.callee?.property?.name === 'ajax') {
      for (const property of node.arguments[0]?.properties ?? []) {
        if (property.key?.name === 'url' && property.value?.type === 'Identifier' && property.value.name === 'greenhouseUrl') requested = true
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit)
      else if (typeof value === 'object' && value?.type) visit(value)
    }
  }
  visit(ast)
  if (!isDeepStrictEqual(declarations, [DEPARTMENTS]) || !requested) {
    throw gap('the widget no longer reads the declared department roster')
  }
}

function worksites(record) {
  return explicitGreenhouseWorksites(record, (label, row) => {
    const office = row.offices?.length === 1 && row.offices[0]
    const normalized = rosterText(label)
    if (normalized === 'New Hampshire Office' && office?.id === 186724
      && office.location === 'New Hampshire, United States') return 'United States'
    if (row.location.name === 'Huntsville, Alabama' && office?.id === 317236 && office.name === 'Mayhem'
      && !office.location && ['Huntsville, Alabama', 'Mayhem'].includes(normalized)) return 'United States'
    return nativeLocationCountryName(normalized)
  })
}

const profile = {
  feed: FEED, employer: 'Bugcrowd', surface: CAREERS, worksites,
  isPostingUrl: row => [
    `https://boards.greenhouse.io/bugcrowd/jobs/${row.id}?gh_jid=${row.id}`,
    `https://job-boards.greenhouse.io/bugcrowd/jobs/${row.id}`,
  ].includes(row.url),
  async readPublisher({ html, json, gap }) {
    verifyPublisher(await html(CAREERS), gap)
    const load = async (url, key) => {
      const groups = (await json(url))?.[key]
      if (!Array.isArray(groups) || groups.some(group => !Array.isArray(group?.jobs))) throw gap('unreadable widget roster groups')
      return reconcilePublicRows(groups.flatMap(group => group.jobs.map(feedPublicRow)))
    }
    return { rows: await load(DEPARTMENTS, 'departments') }
  },
}

export const runCurrentBoard = (provider, options) => runPairedGreenhouseRoster(provider, profile, options)
