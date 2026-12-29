import { parseExpressionAt } from 'acorn'

export const HOME = 'https://www.yanmar.com/global/'
export const JOBS = 'https://www.yanmar.com/global/career/jobs/'
export const CLIENT = 'https://www.yanmar.com/ltc/assets-v2/js/c320600ef3/partial-components.js'
export const SANITY_BRIDGE = 'https://www.yanmar.com/assets-v2/js/809.js'
export const JOBS_APP = 'https://www.yanmar.com/assets-v2/js/529.js'
export const ARTICLE_APP = 'https://www.yanmar.com/assets-v2/js/48.js'

const endpoint = 'https://wvvrocyl.apicdn.sanity.io/v2025-06-01/data/query/production'
const publicClient = '{projectId:"wvvrocyl",dataset:"production",useCdn:!0,withCredentials:!1,apiVersion:"2025-06-01"}'
const countryFilter = '$country in workLocation[]->country->slug.current'
const initialProjection = 'jobs:[],query:{filterList:["_type == $type"],projectionList:'
const metadataQuery = 's=async()=>(await(0,l._v)(300),await n.L.fetch('

function expressionAfter(program, prefix, suffix) {
  const offset = program.indexOf(prefix)
  if (offset === -1 || program.lastIndexOf(prefix) !== offset) throw new Error('YANMAR current JobsApp declaration changed')
  const start = offset + prefix.length
  const stop = program.indexOf(suffix, start)
  if (stop < start) throw new Error('YANMAR current JobsApp declaration has an unexpected boundary')
  const literal = program.slice(start, stop).trim()
  const parsed = parseExpressionAt(literal, 0, { ecmaVersion: 'latest' })
  if (parsed.end !== literal.length) throw new Error('YANMAR current JobsApp declaration has trailing code')
  return parsed
}

export function bindCurrentJobsApp(client, bridge, app) {
  if (!client.includes('Promise.all([o.e(809),o.e(529)]).then(o.bind(o,6529)).then((e=>e.JobsApp))')
    || !client.includes('o.u=e=>"./assets-v2/js/"+(746===e?"vendor-three":e)+".js"') || !client.includes('o.p="/"')
    || !bridge.includes('n.isDefaultApi?"apicdn.sanity.io"') || !bridge.includes('n.cdnUrl=`${c}://${n.projectId}.${l}/v${n.apiVersion}`')
    || !bridge.includes('n.append("query",e)') || !bridge.includes('n.append(`$${e}`,JSON.stringify(r))')
    || !bridge.includes('method:u?"GET":"POST"') || !app.includes(publicClient)
    || !app.includes('case"country":return"' + countryFilter + '"') || !app.includes('i=e=>`*[${e.join(" && ")}]`')
    || !app.includes('u=e=>`{${e.join(", ")}}`') || !app.includes('sort:" | order(startDate desc)",slice:"[0...10]"')
    || !app.includes('"data": ${s}${m}${o}${r},') || !app.includes('"count": count(${s})')
    || !app.includes('href:`${x.$s}${e.slug}/`') || !app.includes('const n="/global/career/jobs/"')) {
    throw new Error('YANMAR current public JobsApp transport, country filter, or list request changed')
  }

  const projection = expressionAfter(app, initialProjection, ',sort:" | order(startDate desc)"')
  const census = expressionAfter(app, metadataQuery, ',{},{})),i=e=>')
  if (projection.type !== 'ArrayExpression' || !projection.elements.every(item => item?.type === 'Literal' && typeof item.value === 'string')
    || census.type !== 'Literal' || typeof census.value !== 'string'
    || !census.value.includes('"count": count(*[_type == "job" && ^._id in workLocation[]->country._ref])')) {
    throw new Error('YANMAR current JobsApp projection or published country counts changed')
  }

  const columns = projection.elements.map(item => item.value)
  for (const name of ['_id', 'title', '"slug": slug.current', 'company->', 'startDate']) {
    if (!columns.includes(name)) throw new Error('YANMAR current JobsApp is missing a native role field')
  }
  return { columns, censusQuery: census.value }
}

export function bindCurrentArticleApp(client, article) {
  if (!client.includes('Promise.all([o.e(809),o.e(48)]).then(o.bind(o,48)).then((e=>e.JobArticleApp))')
    || !article.includes(publicClient) || !article.includes('let r=t[t.length-1]')
    || !article.includes('params:{type:"job",slug:r}};(0,i.rQ)(o)') || !article.includes('isSingle:n=!1})=>{if(n)return"[0]"')
    || !article.includes('"Date Posted"') || !article.includes('(0,J.p6)(t.startDate)')
    || !article.includes('"Job Description"') || !article.includes('"Job Requirement"')) {
    throw new Error('YANMAR current public article query or posting and criteria presentation changed')
  }
  const projection = expressionAfter(article, 'const o={filterList:["_type == $type","slug.current == $slug"],projectionList:',
    ',slice:(0,i.oM)({isSingle:!0})')
  if (projection.type !== 'ArrayExpression' || !projection.elements.every(item => item?.type === 'Literal' && typeof item.value === 'string')) {
    throw new Error('YANMAR current public job article projection changed')
  }
  const columns = projection.elements.map(item => item.value)
  for (const field of ['_id', 'title', '"slug": slug.current', '"company": company->name', 'startDate', 'jobDescription', 'jobRequirement']) {
    if (!columns.includes(field)) throw new Error('YANMAR current public job article is missing a native role field')
  }
  return columns
}

function queryUrl(query, params = {}) {
  const url = new URL(endpoint)
  url.searchParams.set('query', query)
  for (const [name, value] of Object.entries(params)) url.searchParams.set('$' + name, JSON.stringify(value))
  if (url.search.length >= 11264) throw new Error('YANMAR published query exceeds the anonymous GET limit')
  return url.href
}

export const censusUrl = contract => queryUrl(contract.censusQuery)

export function rolePageUrl(slug) {
  if (typeof slug !== 'string' || slug.length > 180 || !slug.split('/').every(value => /^[a-z0-9][a-z0-9()._-]*$/.test(value))) {
    throw new Error('Invalid YANMAR native role slug')
  }
  return new URL(`${slug}/`, JOBS).href
}

export function roleDetailUrl(columns, slug) {
  rolePageUrl(slug)
  if (slug.includes('/') || slug === 'detail') throw new Error('YANMAR public article cannot bind this exact native slug')
  return queryUrl('*[_type == $type && slug.current == $slug]{' + columns.join(', ') + '}[0]', { type: 'job', slug })
}

export function listingUrl(contract, country = null, page = 1) {
  if (!Number.isSafeInteger(page) || page < 1) throw new RangeError('Invalid YANMAR listing page')
  if (country !== null && !/^[a-z0-9-]+$/.test(country)) throw new Error('Invalid YANMAR published country slug')
  const params = { type: 'job' }
  const expressions = ['_type == $type']
  if (country) {
    params.country = country
    expressions.push(countryFilter)
  }
  const rows = '*[' + expressions.join(' && ') + ']'
  const projection = '{' + contract.columns.join(', ') + '}'
  const start = (page - 1) * 10
  return queryUrl(`{\n      "data": ${rows}${projection} | order(startDate desc)[${start}...${start + 10}],\n      "count": count(${rows})\n    }`, params)
}
