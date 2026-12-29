import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js';

export const HOME = 'https://www.mondelezinternational.com/careers/';
export const JOBS = 'https://www.mondelezinternational.com/careers/jobs/';
export const LOCATION_API = 'https://jobs-api.mdlzapps.cloud/jobs/getActiveLocation';
export const DETAIL_API = 'https://jobs-api.mdlzapps.cloud/jobs/getJobById';
const ORIGIN = new URL(HOME).origin;
export const hash = value => createHash('sha256').update(value).digest('hex');
export const need = (condition, message) => {
  if (!condition) throw Object.assign(Error(`Mondelez native: ${message}`), {
    failureKind: 'parser_or_contract_error', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  });
};
const one = (values, message) => { need(values.length === 1, message); return values[0]; };
const key = node => node?.type === 'Identifier' ? node.name : node?.value;
const unique = (text, value) => need(text.split(value).length === 2, `current producer declaration changed: ${value}`);
const pins = {
  runtime: ['/webpack-runtime-fe5fd65a63d33621a790.js', '5059b88ba1059fc98d4d62e87a6b1a8133c9581378eda2b06cfd4090e8518145'],
  shared: ['/dc6a8720040df98778fe970bf6c000a41750d3ae-02a650d03744f8d5207c.js', '1a15b376fe6cdd852a9beb85ed9acedcbe40414554c06999adb2811d579be891'],
  listingEntry: ['/component---src-pages-job-listing-page-js-7a7dc5a71819473d22e6.js', 'bd3f607e7ceffe96105bfd22a7359b2e853bf9fbe9df02adde8ed48c7992c9f8'],
  listing: ['/89ef600ea21e416f54ed9f32e367a78889fd2d1a-30390db1988b9d377108.js', '4c9656444a38147d2d425154bf29d054a140bc08cbe58574039df25e73ec2e9c'],
  commons: ['/commons-280e5efe609b25b8ecf4.js', '5ecdf73988f8d583b16a537822dbf64cfa9ededb645bd3aa31454cf71550d87c'],
  roleEntry: ['/component---src-pages-careers-jobs-job-jobid-jobtitle-js-18a4618bba4d0150ba00.js', '80c0249025f3a705f47f2f68d9d281fec7a3ac3c1351a1a9f5e914e965e9f501'],
  chunk8950: ['/141ac6eaa9d31d4bf3295fe0ab6ed47e1c131be4-98fb5a5f369de4af6666.js', 'd7d9fba7be61ec9f43f96a84bfa7d96b25ff1f8c67d3b516fd5c6628da4610cb'],
  chunk641: ['/81c908000ed8df447f12a183c2d1c907f07f98d9-f18ef3ad3777e6d3e78b.js', 'db06a78728116111233b3f95c91d7702a12e5c92ec72484f6fbfcf08fc5281b2'],
  chunk7411: ['/1ed5827f2bd424862415f9b1a6b26a437a756aca-35aef6a451cf0d1489ab.js', '993569be85ba784022b117691cf84459f71dd5102947e0032a5a7652841cebc2'],
};
const walk = (root, predicate) => {
  const pending = [root], found = [];
  let visited = 0;
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== 'object') continue;
    need(++visited < 1000000, 'program syntax bound');
    if (predicate(node)) found.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) pending.push(...value);
      else if (value && typeof value === 'object') pending.push(value);
    }
  }
  return found;
};
const module = (source, id) => one(walk(parse(source, { ecmaVersion: 'latest', sourceType: 'script' }), node =>
  node.type === 'Property' && node.key?.value === id && node.value?.type === 'FunctionExpression'), `current module ${id} identity`).value;
const literal = node => { need(node?.type === 'Literal' && typeof node.value === 'string', 'native literal producer changed'); return node.value; };

function page(html, pagePath, component) {
  const document = readNativeDocument(html);
  need(document.nodes(node => node.tag === 'base').length === 0, 'unqualified page base');
  const scripts = document.nodes(node => node.tag === 'script');
  const mapping = one(scripts.filter(node => node.attrs.id === 'gatsby-chunk-mapping' && !node.attrs.src), 'current page component authority');
  const prefix = '/*<![CDATA[*/window.___chunkMapping=', suffix = ';/*]]>*/';
  need(mapping.raw.startsWith(prefix) && mapping.raw.endsWith(suffix), 'current chunk mapping syntax');
  const raw = mapping.raw.slice(prefix.length, -suffix.length);
  unique(raw, `"${component}":`);
  const values = JSON.parse(raw), selected = values[component];
  need(Array.isArray(selected) && selected.length === 1 && typeof selected[0] === 'string', 'selected component declaration');
  const declarations = scripts.filter(node => !node.attrs.src).map(node => node.raw || '').join('\n');
  unique(declarations, `window.pagePath="${pagePath}";`);
  const external = scripts.filter(node => node.attrs.src).map(node => new URL(node.attrs.src, ORIGIN).href);
  need(external.filter(url => url === ORIGIN + pins.runtime[0]).length === 1, 'current active runtime declaration');
  need(external.filter(url => url === ORIGIN + pins.shared[0]).length === 1, 'current active shared declaration');
  return { componentPath: selected[0], runtimePath: pins.runtime[0], sharedPath: pins.shared[0] };
}
function runtimePaths(text, chunks) {
  unique(text, 'o.p="/"');
  const producer = one([...text.matchAll(/o\.u=function\(e\)\{return\(\{([^}]+)\}\[e\]\|\|e\)\+"-"\+\{([^}]+)\}\[e\]\+"\.js"\}/g)], 'current chunk path producer');
  const map = source => {
    const entries = [...source.matchAll(/(\d+):"([a-z0-9-]+)"/g)];
    need(entries.map(row => row[0]).join(',') === source, 'literal chunk map changed');
    const result = Object.fromEntries(entries.map(row => [row[1], row[2]]));
    need(Object.keys(result).length === entries.length, 'duplicate native chunk'); return result;
  };
  const names = map(producer[1]), hashes = map(producer[2]);
  return chunks.map(chunk => {
    need(Object.hasOwn(names, chunk) && Object.hasOwn(hashes, chunk), 'undeclared native dependency');
    return `/${names[chunk]}-${hashes[chunk]}.js`;
  });
}
async function program(reader, name, declaredPath) {
  need(declaredPath === pins[name][0], `selected ${name} program path changed`);
  const url = new URL(declaredPath, ORIGIN).href;
  reader.allow(url, 'javascript', 'GET');
  const packet = await reader.read(url, 'javascript');
  need(packet.bodySHA256 === pins[name][1], `${name} program fingerprint changed`);
  return packet.rawText;
}

export async function readListingAuthority(reader) {
  const home = await reader.read(HOME, 'html');
  const document = readNativeDocument(home.rawText);
  need(!document.nodes(node => node.tag === 'base').length, 'corporate authority base changed');
  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string');
  need(links.some(node => {
    try { return new URL(node.attrs.href, HOME).href === JOBS && /jobs|roles|opportunities|search/i.test(document.text(node)); } catch { return false; }
  }), 'current corporate jobs authority unavailable');
  reader.allow(JOBS, 'html', 'GET');
  const jobs = await reader.read(JOBS, 'html');
  const declaration = page(jobs.rawText, '/careers/jobs/', 'component---src-pages-job-listing-page-js');
  const runtime = await program(reader, 'runtime', declaration.runtimePath);
  await program(reader, 'shared', declaration.sharedPath);
  const entry = await program(reader, 'listingEntry', declaration.componentPath);
  unique(entry, '"./JobListing/JobListing":[35456,9,9351,5837]');
  unique(entry, '"./JobDetail/JobDetails":[47633,9,9351,8950,641,7411]');
  const [commonsPath, listingPath] = runtimePaths(runtime, [9351, 5837]);
  const commons = await program(reader, 'commons', commonsPath);
  const listing = await program(reader, 'listing', listingPath);
  const locationModule = module(listing, 33711);
  const locationPost = one(walk(locationModule, node => node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
    && key(node.callee.property) === 'post' && node.arguments[0]?.value === LOCATION_API), 'current native location producer');
  need(locationPost.arguments[1]?.type === 'ObjectExpression' && locationPost.arguments[1].properties.length === 0, 'native location payload changed');
  const header = one(walk(locationModule, node => node.type === 'Property' && key(node.key) === 'appid'), 'native public location header');
  const appid = literal(header.value);
  const searchModule = module(commons, 64696);
  const search = one(walk(searchModule, node => node.type === 'Property' && key(node.key) === 'getSearchResults'), 'current recruitment search function').value;
  need(search?.type === 'ArrowFunctionExpression' && search.async === true, 'current recruitment search function changed');
  const indexCall = one(walk(search, node => node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
    && key(node.callee.property) === 'initIndex'), 'current search index producer');
  const applicationId = literal(indexCall.callee.object.arguments[0]), publicKey = literal(indexCall.callee.object.arguments[1]);
  const index = literal(one(walk(search, node => node.type === 'VariableDeclarator' && node.id?.name === indexCall.arguments[0]?.name
    && node.init?.type === 'Literal'), 'current literal index').init);
  need(applicationId === 'QDCQK4BJ5R' && index === 'Mondelezinternational_en_joblist_jobposting_start_date_desc', 'current search identity changed');
  const searchURL = new URL(`https://${applicationId}-dsn.algolia.net/1/indexes/${encodeURIComponent(index)}/query?x-algolia-agent=${encodeURIComponent('Algolia for JavaScript (4.14.2); Browser')}`).href;
  reader.allow(LOCATION_API, 'json', 'POST'); reader.allow(searchURL, 'json', 'POST');
  return { runtime, entry, appid, searchURL,
    searchHeaders: { 'x-algolia-api-key': publicKey, 'x-algolia-application-id': applicationId, 'content-type': 'application/x-www-form-urlencoded' },
    proof: { type: 'current-pinned-native-programs', programExecution: false, home: HOME, jobs: JOBS, declaration,
      programs: Object.fromEntries(['runtime', 'shared', 'listingEntry', 'commons', 'listing'].map(name => [name, { path: pins[name][0], sha256: pins[name][1] }])), index, applicationId } };
}
export function indiaSelection(countries) {
  need(Array.isArray(countries) && countries.length > 0 && countries.length <= 250, 'native country table unavailable');
  const india = one(countries.filter(row => row?.countryCode === 'IN' || row?.countryName === 'India'), 'explicit India country identity');
  need(india.countryCode === 'IN' && india.countryName === 'India' && Array.isArray(india.locations), 'explicit India country identity');
  need(india.locations.length > 0 && india.locations.length <= 1000, 'native India location bound');
  for (const row of india.locations) need(row && typeof row.label === 'string' && row.label.length
    && typeof row.value === 'string' && row.value.length && row.value.length <= 160, 'native India location row');
  const selected = [...india.locations].sort((left, right) => left.label > right.label ? 1 : right.label > left.label ? -1 : 0).map(row => row.value);
  need(new Set(selected).size === selected.length, 'duplicate native India location');
  return selected;
}
export function searchBody(ids, pageNumber) {
  const facets = ids.map(id => `Job_Posting_Location_Data.Primary_Location_Reference: ${id}`)
    .concat(ids.map(id => `Job_Posting_Location_Data.Additional_Location_Reference: ${id}`));
  const body = JSON.stringify({ query: '', facetFilters: [facets], ...(pageNumber > 0 ? { page: pageNumber } : {}), hitsPerPage: 20 });
  need(Buffer.byteLength(body) <= 65536, 'native India query bound'); return body;
}
export const apiHeaders = appid => ({ appid, Accept: 'application/json, text/plain, */*', 'Content-Type': 'application/json' });
export async function readDetailAuthority(reader, authority, row) {
  need(row && /^R-\d+$/.test(row.objectID) && Array.isArray(row.Job_Posting_Title) && row.Job_Posting_Title.length === 1
    && typeof row.Job_Posting_Title[0] === 'string' && row.countryCode !== 'US', 'unqualified selected native role route');
  const title = row.Job_Posting_Title[0], roleURL = `${ORIGIN}/careers/jobs/job?jobid=${row.objectID}&jobtitle=${encodeURIComponent(title)}`;
  reader.allow(roleURL, 'html', 'GET');
  let packet = await reader.read(roleURL, 'html', {}, { allowRedirect: true });
  let shellURL = roleURL;
  if (packet.status === 301) {
    const location = packet.headers.location;
    need(typeof location === 'string' && location.length < 4096, 'native role redirect missing');
    const next = new URL(location, roleURL);
    need(next.origin === ORIGIN && next.pathname === '/careers/jobs/job/index.html' && !next.username && !next.password && !next.hash
      && [...next.searchParams.keys()].join(',') === 'jobid,jobtitle' && next.searchParams.get('jobid') === row.objectID
      && next.searchParams.get('jobtitle') === title, 'native role redirect identity changed');
    shellURL = next.href; reader.allow(shellURL, 'html', 'GET'); packet = await reader.read(shellURL, 'html');
  }
  const declaration = page(packet.rawText, '/careers/jobs/job/', 'component---src-pages-careers-jobs-job-jobid-jobtitle-js');
  await program(reader, 'roleEntry', declaration.componentPath);
  const paths = runtimePaths(authority.runtime, [8950, 641, 7411]), programs = [];
  for (let index = 0; index < paths.length; index++) programs.push(await program(reader, `chunk${[8950, 641, 7411][index]}`, paths[index]));
  const selected = module(programs[2], 47633);
  const call = one(walk(selected, node => node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
    && key(node.callee.property) === 'post' && node.arguments[0]?.value === DETAIL_API), 'current native detail producer');
  need(call.arguments[1]?.type === 'ObjectExpression' && call.arguments[1].properties.map(property => key(property.key)).join(',') === 'siteId,jobId'
    && literal(call.arguments[1].properties[0].value) === 'foodService', 'native detail payload changed');
  const appid = literal(one(walk(selected, node => node.type === 'Property' && key(node.key) === 'appid'), 'native public detail header').value);
  need(appid === authority.appid, 'native API publisher identity changed');
  reader.allow(DETAIL_API, 'json', 'POST');
  return { appid, siteId: 'foodService', proof: { roleURL, shellURL, declaration, selectedModule: 47633, programExecution: false,
    programs: Object.fromEntries(['roleEntry', 'chunk8950', 'chunk641', 'chunk7411'].map(name => [name, { path: pins[name][0], sha256: pins[name][1] }])) } };
}
