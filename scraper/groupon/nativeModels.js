import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument,activeHead,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {nativeCountryName} from '../../scraper-support/shared/nativeJobPosting.js'

export const ENTRY='https://www.grouponcareers.com/',PRIMARY='https://careers.groupon.com/',API='https://api-core.livingsocial.com/careers/jobs'
export const MODULES={main:{path:'index-Ax6y42Wp.js',sha:'a1ed719fbfef73ef23b6e8b3cd99540aa6430d743289d24c26158fa034ca27d1'},origins:{path:'src-D1ipTgb0.js',sha:'d2fe89a21723b6af3dca2e6f8f672575d45a19b43ed9dbb28ccbc524f6f61005'},roles:{path:'page-D1ud1n30.js',sha:'31d3a164851b495cc2654ae7531d95f2ba29b697300475629334741ef8bd0d43'},detail:{path:'useJob-CUjdKsOP.js',sha:'ea5dcaeb284a5a4ab5f6a267c9ef665181f1bcf9e6acb403518958f75d505dd7'},locations:{path:'locations-C3ZnT-yL.js',sha:'f8cc099c0deb019e88e81611f1e496878de18723dcb971e5206b9d9ece35b971'}}
// These exact published clients share the reviewed production GET and full
// criteria contracts. The declared entry selects its entire matching graph.
export const CURRENT_MODULES={main:{path:'index-kQ8lO2tS.js',sha:'fcbbfbc2e5eed21787ebbc1a187cbfbfd0d2d9aa3a64238085e6b517afe07204'},origins:{path:'src-w5C0Sia3.js',sha:'a493598602e7499fd8b5e8fef89711d999d8c9ef8f4844be9881f1e9a0a4caf0'},roles:{path:'page-Dp0bProt.js',sha:'ae52e5cef72868d9a9894999ef6f4411687b1890b7c98361baa07e512df0bab0'},detail:{path:'useJob-vB8fc8As.js',sha:'e4301da6b22e1454910bd37a3d4203182a26052f4a9775946cd11d8895de2565'},locations:MODULES.locations}
export const CURRENT_20261110_MODULES={main:{path:'index-Doyq3TRB.js',sha:'3937e4ee67292fed831755b6c5a25f47ba592d342f96193b0d5069502afc254b'},origins:{path:'src-dGgtAKLy.js',sha:'580f573465192b3a79cdcd6c62d92f12ef94865ef3d29a993abd2298dad41b03'},roles:{path:'page-DkBDFwow.js',sha:'e7ff4016b3caaff126d848cccd58a6f89d65da3d562e9078040123b2a6771439'},detail:{path:'useJob-Dd5siOF_.js',sha:'4466fbe2e23e0ee22b0a00df9a69b075e0fa356bab8a850ed1e11821be579086'},locations:MODULES.locations}
export const CURRENT_20261111_MODULES={main:{path:'index-ddzPHZYi.js',sha:'05697a5c15dec6db7363f7473a82cc27e7f29e7d6036d9a45b75e6040f93f78f'},origins:{path:'src-BvLlLOJG.js',sha:'f8eeeffc5de4365fecc8cd2eb3974ab217f4bbc522deb19bba705283d82baaf9'},roles:{path:'page-B0S3JwUh.js',sha:'517f6b0c9d6ff0f8db48178a8737ac74046459fbe0a39af00e5f0db1b85d4850'},detail:{path:'useJob-BKEJaqyG.js',sha:'b36df55429f73161276d71480a18f89421100f8b1d4de5652b398f3fa1ab41a8'},locations:MODULES.locations}
export const CURRENT_20261113_MODULES={main:{path:'index-BUJgqbI9.js',sha:'0e9a525919dfc2374369375cfee77b1f820dd5efac5106883da7316ec5565266'},origins:{path:'src-B3tk8w2V.js',sha:'950352ebd259d0efb18932b2945e023bf829edf79443f9e106ece3c76c692101'},roles:{path:'page-mQHeHhro.js',sha:'9d0c25cb8d3eb16a6e17529f949758685d384b46ab4729ef96d2b32e1f2484ca'},detail:{path:'useJob-C89Jdq1v.js',sha:'983b98639654b238fdb40d2a22b0fb7f151e79db0e465be617f32623bfba3dd2'},locations:MODULES.locations}
export const CURRENT_20261116_MODULES={main:{path:'index-2IowuTf6.js',sha:'05fcfff9b2f7dac72999000e0909854cd67d32fb2d3573f5f8dcefc8d909d460'},origins:{path:'src-Cs2mm8JW.js',sha:'be56366730e31f8afea599b7b8bbd61b05230eb79399a2a206580fdae0de9d8c'},roles:{path:'page-DktFSOPE.js',sha:'0854f5453329187469ee899db26d0aaa8387e21671472e85c927236fa2303085'},detail:{path:'useJob-DvA4pv2Q.js',sha:'61cf45ff1dc98963ddf84aa3c4f0fcb099b55b3621cb81992d63534718824076'},locations:MODULES.locations}
// The fresh default response rolled to this exact graph after the earlier
// Nov16 capture. Only build filenames and AST-owned telemetry literals differ.
export const CURRENT_20261117_MODULES={main:{path:'index-wTVOiLWE.js',sha:'5d84003f28dedab49b02dea4fde94807ddbc9a96d93401eff93d3ed769cbc387'},origins:{path:'src-B7ntEYHL.js',sha:'8ecb515d3fddc32296c92561de2bb754cc1b6a82fedc1b1d6470fd00cb685525'},roles:{path:'page-8hIpO67b.js',sha:'564e6482847e3252a3924cedb64f8efca48b2ee06e8c87989c21e13af31505cb'},detail:{path:'useJob-CPR5-WtU.js',sha:'c6a5b8cdf8506f5cea6284389519d310f1af696ca39b2e51899a52718dad0649'},locations:MODULES.locations}
// Nov19 publishes a new exact graph: the two careers GET methods, production
// client and full criteria renderer remain unchanged. Other changes include
// generated support-desk methods and a wildcard page route; browser and company
// scope remain held. Keep every original program byte pinned as a finite tuple.
export const CURRENT_20261119_MODULES={main:{path:'index-CHl4g8nw.js',sha:'8220cf52e15a68aa735a9c0039423d1a0b0680d735d3760d4404da8a84922b29'},origins:{path:'src-BLzOSnaW.js',sha:'f14e8d4cb1c935dac309222e2b69eefbb5fe74d4227aa34235b73259fc195956'},roles:{path:'page-B1DyGGW_.js',sha:'c8281e89b42cf7f25ebf92bcf25be0391b9a7e8092db6474eaf90161d7384df4'},detail:{path:'useJob-D5vR3AG-.js',sha:'4065ace3a28f831ef1de0f539f804de763b62f72921ed79c058b67824e83a8d5'},locations:MODULES.locations}
// Nov20 retains the exact careers GET and full role renderer. The reviewed
// functional additions are generated mcp_customers OAuth methods, which this
// static reader never executes. Keep this complete graph pinned independently.
export const CURRENT_20261120_MODULES={main:{path:'index-BJfNRE2S.js',sha:'656ed17311ad56406db62001c13c654ae8ce4715929a23798f4b05677c2e40f9'},origins:{path:'src-Chmq7nvF.js',sha:'0163484043633802bc95636e171feadcab7e4a8528b9728a6b8861199b2e1b1b'},roles:{path:'page-DnT3o9iZ.js',sha:'b147d82e05d3d191599bc493ec45acbc954617f81b9b3a1509cb46242b10022a'},detail:{path:'useJob-DwsXeAll.js',sha:'bba55531fb17ce79da8d12edb96987be627d77636af840a66edeeb7b0f4670fa'},locations:MODULES.locations}
// Current published GET methods and whole role renderer remain unchanged;
// retain the complete new graph independently from earlier deployments.
export const CURRENT_20261125_MODULES={main:{path:'index-BDMW3WUv.js',sha:'393621a5bb558906574aa208fe6f89c892d611b027d831958b6d20ebcae1aef0'},origins:{path:'src-ORtK68OJ.js',sha:'485d346525a56f9c75942f468bab2620fbec8eb6b0c9a5432d22028b481cd154'},roles:{path:'page-BvsMC2Uo.js',sha:'4f060c33fb761d8cb7e4a063db3754c78d1e83d219db64943d1bf19e365969a1'},detail:{path:'useJob-jN_iMHzv.js',sha:'dafc047a61da7a4d537e2c2240d71e1331c042a4a00fbd76ceb031599fb1d948'},locations:MODULES.locations}
// This complete current graph retains the two public careers GET methods and
// whole role criteria consumer. Its route/client bindings have their own exact
// plan below; other SDK, dependency and browser behavior is not inferred.
export const CURRENT_20261128_MODULES={main:{path:'index-DMEepMtj.js',sha:'c50f11965f510bccd5d46d225dd225effe59f09121f18c0e5414c2ba7b32dde4'},origins:{path:'src-Ki0Cnzhk.js',sha:'18a770e709babc1147f92bd71ee93896420775a7b9c052e53ff2531b3920368e'},roles:{path:'page-Cco3wRb4.js',sha:'5d39ad737534e6da8ca0b192179191182dcdf43494bd7af93c7e538e225ee5e8'},detail:{path:'useJob-B43A6q3w.js',sha:'faa03b089e7930ed1a321455deb0e9e05445a526fbee94bc86ce73511a8c10bd'},locations:MODULES.locations}
// The complete careers SDK namespace and whole roles consumer retain their
// reviewed contracts. Keep this exact graph and its changed bindings separate;
// broader SDK/browser changes do not qualify company scope or applications.
export const CURRENT_20261207_MODULES={main:{path:'index-DinsqEQs.js',sha:'54c17bba11e06205aeffa40de06747c1dbb6bc0489fdda74465e3d639575eede'},origins:{path:'src-CiJGicR7.js',sha:'e38e272f19a91426e831f43ddab24aaa15ad75b63cc260fca8aeeaad5d9cfa27'},roles:{path:'page-BzXtXv1S.js',sha:'2dcdf481df1398ba920800f07a7b2c40850676e3a1651fdd3bfc3333e8af10bc'},detail:{path:'useJob-CVazzdYM.js',sha:'c20255e92a546c535517e524be20fb8876c5f8eb9aaf53959e6e3622ca73348f'},locations:MODULES.locations}
// The current careers namespace is AST-identical to Dec7 in both clients.
// The whole roles AST changes only its eight observed import paths and two
// leading telemetry literals. Pin the new graph and its own binding plan.
export const CURRENT_20261219_MODULES={main:{path:'index-O8E_XDIH.js',sha:'6c9d6ad1b6fbf43294c09ddb09a4b5f70d543597eecb4b6f55e43e2e61692eea'},origins:{path:'src-Bdr4EBTz.js',sha:'944f739fb6a6810e7813661abf769794f565de579321f02278e5496db869c779'},roles:{path:'page-o5jEEvw0.js',sha:'5bddaca2302945eaa579a24db6b5943675086a2fb2c441f0e0d9dcc2c327b624'},detail:{path:'useJob-BrMpAdpz.js',sha:'774cd6278556bd2c0efb6d54c2b7e26fee842ebcc80ac6959df95d7961789fbe'},locations:MODULES.locations}
const CURRENT_20261228_MODULES={
 main:{path:'index-BvR88TXZ.js',sha:'3826ac5b8f5688b3a8ea38ca00d292818ed13da6dd4e3c9251c85d8baa4be2c1'},
 origins:{path:'src-D44v4lb1.js',sha:'5fcb5d1ace4a119e4d58a865d172da9374293746731ae8ea8ef588c4966387db'},
 roles:{path:'page-BO9-bBAZ.js',sha:'60edb143d04231c6ba96232ee587997b22b2bcbd010743a3ed53ba3522fe8c1f'},
 detail:{path:'useJob-qJOnzM7d.js',sha:'391845a9616f40b7f881911b45d73f70b415dbad7c689c48984264506643d11f'},
 locations:{path:'locations-SdfVBM0R.js',sha:'64040147617e6f21be3c8fc174cce19416ce41d1d90866f958c40b360da5c764'},
}
export const MODULE_PROFILES=[MODULES,CURRENT_MODULES,CURRENT_20261110_MODULES,CURRENT_20261111_MODULES,CURRENT_20261113_MODULES,CURRENT_20261116_MODULES,CURRENT_20261117_MODULES,CURRENT_20261119_MODULES,CURRENT_20261120_MODULES,CURRENT_20261125_MODULES,CURRENT_20261128_MODULES,CURRENT_20261207_MODULES,CURRENT_20261219_MODULES,CURRENT_20261228_MODULES]
const completePublisherDigests=new Map([
 [CURRENT_20261219_MODULES,'e9264d0296cad4571a3d1039b78ef7ed93d79103d1d1e33bdd41e4c84beda819'],
 [CURRENT_20261228_MODULES,'559bbcc1fa77ccf2ba182f70ac15760ecb7e6daeefc8d5cc4d94571a00052bf3'],
])
export const profileModuleURL=(key,modules)=>new URL('assets/'+modules[key].path,PRIMARY).href
export const moduleURL=key=>profileModuleURL(key,MODULES)
export function profileForPublisher(value){
 const href=new URL(value.module.attrs.src,PRIMARY).href
 const profile=MODULE_PROFILES.find(modules=>profileModuleURL('main',modules)===href)
 need(profile,'current declared main module changed')
 return profile
}
export const sha=value=>createHash('sha256').update(value).digest('hex')
export const need=(value,message)=>{if(!value)throw Object.assign(Error('Groupon native: '+message),{abortRetries:true})}
export const norm=value=>String(value??'').replace(/\s+/g,' ').trim()
export const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const countryLabel=value=>value==='USA'?'United States':value==='UAE'?'United Arab Emirates':nativeCountryName(value)
const one=(values,label)=>{need(values.length===1,'one '+label+' required');return values[0]}
const walk=(node,visit)=>{if(!node||typeof node!=='object')return;visit(node);for(const value of Object.values(node))if(Array.isArray(value))value.forEach(v=>walk(v,visit));else if(value&&typeof value==='object')walk(value,visit)}
const whole=node=>typeof node==='string'?node:{tag:node.tag,attrs:{...node.attrs},children:node.children.map(whole),...(node.raw===undefined?{}:{raw:node.raw})}
const rawText=node=>typeof node==='string'?decodeNativeEntities(node):node.children.map(rawText).join(' ')
const exactKeys=(value,keys,label)=>need(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join('|')===keys.slice().sort().join('|'),label+' native fields changed')
const string=node=>node?.type==='Literal'&&typeof node.value==='string'?node.value:node?.type==='TemplateLiteral'&&!node.expressions.length?node.quasis[0].value.cooked:null

export function publisher(html){
 const d=readNativeDocument(html),head=activeHead(html),scripts=d.nodes(n=>n.tag==='script'&&n.attrs.type==='module'&&n.attrs.src),description=d.nodes(n=>n.tag==='meta'&&n.attrs.name==='description'),roots=d.nodes(n=>n.attrs.id==='root')
 need(head.titles.length===1&&head.titles[0]==='Groupon Careers'&&description.length===1&&/^Join Groupon [\s\S]*explore open roles, meet our teams/.test(description[0].attrs.content),'current first-party careers identity changed')
 const modules=scripts.length===1&&MODULE_PROFILES.find(profile=>new URL(scripts[0].attrs.src,PRIMARY).href===profileModuleURL('main',profile))
 need(roots.length===1&&!d.text(roots[0])&&modules,'current declared main module changed')
 const expectedPublisher=completePublisherDigests.get(modules)
 if(expectedPublisher)need(sha(html)===expectedPublisher,'current whole publisher changed')
 return{head,description:whole(description[0]),root:whole(roots[0]),module:whole(scripts[0]),originalHTML:html,bodySHA256:sha(html)}
}
export function program(code,key,modules=MODULES){
 need(typeof code==='string'&&sha(code)===modules[key].sha,'declared '+key+' program changed; review before native API reads')
 let ast;try{ast=parse(code,{sourceType:'module',ecmaVersion:'latest'})}catch{need(false,'unreadable current declaration')}
 return{key,url:profileModuleURL(key,modules),bodySHA256:sha(code),wholeProgram:code,ast}
}
export function loadingContract(programs){
 const {main,origins,roles,detail,locations}=programs
 const modules=MODULE_PROFILES.find(profile=>profileModuleURL('main',profile)===main.url)
 need(modules&&Object.keys(modules).every(key=>programs[key].url===profileModuleURL(key,modules)),'mixed reviewed native program graphs')
 // Nov16 changes minifier bindings in the complete pinned graph. Each exact
 // graph keeps its own route/client plan; mixed or unseen programs still fail.
 const recentBindings=modules===CURRENT_20261116_MODULES||modules===CURRENT_20261117_MODULES||modules===CURRENT_20261119_MODULES||modules===CURRENT_20261120_MODULES||modules===CURRENT_20261125_MODULES
 const latest=modules===CURRENT_20261219_MODULES, currentDecember=modules===CURRENT_20261228_MODULES
 const roleBinding=currentDecember?'G7':latest?'WA':modules===CURRENT_20261207_MODULES?'yS':recentBindings?'eS':'nS'
 const originalClient=latest?'function UE(){return c(`production`,!0)}function WE(){return s(`core`,UE())}function GE(){return HE({baseUrl:WE()})}':modules===CURRENT_20261207_MODULES?'function yv(){return c(`production`,!0)}function bv(){return s(`core`,yv())}function xv(){return vv({baseUrl:bv()})}':modules===CURRENT_20261128_MODULES?'function nv(){return c(`production`,!0)}function rv(){return s(`core`,nv())}function iv(){return tv({baseUrl:rv()})}':recentBindings?'function ev(){return c(`production`,!0)}function tv(){return s(`core`,ev())}function nv(){return $_({baseUrl:tv()})}':'function nv(){return d(`production`,!0)}function rv(){return a(`core`,nv())}function iv(){return tv({baseUrl:rv()})}'
 const knownProductionClient=currentDecember?[
  'function Ub(){return c(`production`,!0)}',
  'function Wb(){return s(`core`,Ub())}',
  'function Gb(){return Hb({baseUrl:Wb()})}',
 ].every(proof=>main.wholeProgram.includes(proof)):main.wholeProgram.includes(originalClient)
 const jsxNamespace=latest||currentDecember?'A':'P'
 let declaredRole=main.wholeProgram.includes(roleBinding+'='+(latest?'ED':'q')+'(()=>$(()=>import(`./'+modules.roles.path+'`)')
 if(currentDecember){
  const loaders=[]
  walk(main.ast,node=>{
   if(node.type==='VariableDeclarator'&&node.id.name===roleBinding)walk(node.init,expression=>{
    if(expression.type==='ImportExpression')loaders.push(string(expression.source))
   })
  })
  declaredRole=loaders.length===1&&loaders[0]==='./'+modules.roles.path
 }
 need(declaredRole&&main.wholeProgram.includes('path:`roles`,element:(0,'+jsxNamespace+'.jsx)('+roleBinding+',{}'),'current roles route binding changed')
 need(knownProductionClient&&main.wholeProgram.includes('.careers.jobsList()'),'current production inventory client changed')
 need(origins.wholeProgram.includes('core:{')&&origins.wholeProgram.includes('production:`api-core.livingsocial.com`'),'native production core origin changed')
 need(detail.wholeProgram.includes('async jobsList(){return await(await this.baseClient.callTypedAPI(`GET`,`/careers/jobs`)).json()}')&&detail.wholeProgram.includes('async jobGetById(e){return await(await this.baseClient.callTypedAPI(`GET`,`/careers/jobs/${encodeURIComponent(e)}`)).json()}'),'native GET declarations changed')
 need(roles.wholeProgram.includes('t.contentHtml')&&roles.wholeProgram.includes('dangerouslySetInnerHTML:{__html:t.contentHtml}')&&roles.wholeProgram.includes('/apply/?job=${e}'),'whole current role rendering contract changed')
 if(modules===CURRENT_20261207_MODULES)need([
  [main,'import{i as a,n as o,r as s,t as c}from"./src-CiJGicR7.js"'],
  [main,'function vv(e){let t=_v(e),n=t.baseUrl??mv(pv(t.env)),r=gv(t);return new $h(n,{fetcher:dv(t.fetcher??fetch,`core`),requestInit:{...t.requestInit??{},headers:r}})}'],
  [main,'async function Zx(){return(await xv().careers.jobsList()).jobs}'],
  [main,'Xx(`careers-jobs`,Zx,{revalidateOnFocus:!1})'],
  [main,'xv as s'],
  [roles,'import{a as r,l as i,o as a,r as o}from"./index-DinsqEQs.js"'],
  [roles,'import{t as s}from"./useJob-CVazzdYM.js"'],
  [detail,'import{i as e,s as t}from"./index-DinsqEQs.js"'],
  [detail,'async function Q([,e]){return(await t().careers.jobGetById(e)).job}'],
 ].every(([owner,declaration])=>owner.wholeProgram.includes(declaration)),'current consumer binding changed')
 if(latest)need([
  [main,'import{i as a,n as o,r as s,t as c}from"./src-Bdr4EBTz.js"'],
  [main,'function HE(e){let t=VE(e),n=t.baseUrl??RE(LE(t.env)),r=BE(t);return new Cw(n,{fetcher:FE(t.fetcher??fetch,`core`),requestInit:{...t.requestInit??{},headers:r}})}'],
  [main,'async function SA(){return(await GE().careers.jobsList()).jobs}'],
  [main,'xA(`careers-jobs`,SA,{revalidateOnFocus:!1})'],
  [main,'GE as s'],
  [roles,'import{a as r,l as i,o as a,r as o}from"./index-O8E_XDIH.js"'],
  [roles,'import{t as s}from"./useJob-BrMpAdpz.js"'],
  [detail,'import{i as e,s as t}from"./index-O8E_XDIH.js"'],
  [detail,'async function Q([,e]){return(await t().careers.jobGetById(e)).job}'],
 ].every(([owner,declaration])=>owner.wholeProgram.includes(declaration)),'current consumer binding changed')
 if(currentDecember)need([
  [main,'import{i as a,n as o,r as s,t as c}from"./src-D44v4lb1.js"'],
  [main,'function Hb(e){let t=Vb(e),n=t.baseUrl??Rb(Lb(t.env)),r=Bb(t);return new C3(n,{fetcher:Fb(t.fetcher??fetch,`core`),requestInit:{...t.requestInit??{},headers:r}})}'],
  [main,'async function S7(){return(await Gb().careers.jobsList()).jobs}'],
  [main,'x7(`careers-jobs`,S7,{revalidateOnFocus:!1})'],
  [main,'Gb as s'],
  [roles,'import{a as r,l as i,o as a,r as o}from"./index-BvR88TXZ.js"'],
  [roles,'import{t as m}from"./useJob-qJOnzM7d.js"'],
  [detail,'import{i as e,s as t}from"./index-BvR88TXZ.js"'],
  [detail,'async function Q([,e]){return(await t().careers.jobGetById(e)).job}'],
 ].every(([owner,declaration])=>owner.wholeProgram.includes(declaration)),'current consumer binding changed')
 return{inventoryURL:API,method:'GET',detailPath:'/careers/jobs/{literal-published-id}',publishedApplicationTemplate:PRIMARY+'apply/?job={literal-published-id}',programs:Object.fromEntries(Object.entries(programs).map(([k,p])=>[k,{url:p.url,bodySHA256:p.bodySHA256}])),officeCountryModels:officeModels(locations),publisherProgramsExecuted:false,initialSSRInventoryClaimed:false}
}
function officeModels(module){
 const bindings=new Map(),maps=[]
 for(const declaration of module.ast.body.filter(n=>n.type==='VariableDeclaration'))for(const node of declaration.declarations)if(node.id.type==='Identifier')bindings.set(node.id.name,node.init)
 walk(module.ast,node=>{if(node.type==='ObjectExpression'&&node.properties.length&&node.properties.every(p=>p.type==='Property'&&string(p.key)?.startsWith('/content/locations/')))maps.push(node)})
 const map=one(maps,'native office data map'),models=map.properties.map(property=>{
  const path=string(property.key),node=bindings.get(property.value.name),raw=string(node);need(typeof raw==='string'&&raw.startsWith('---\n')&&raw.endsWith('---\n'),'literal whole office frontmatter required')
  const fields={},lines=raw.slice(4,-4).split('\n');let list
  for(const line of lines){if(!line)continue;const item=/^  - (.+)$/.exec(line);if(item){need(list&&Array.isArray(fields[list]),'unbound native office list');fields[list].push(item[1]);continue}const match=/^([A-Za-z]+):(?: (.*))?$/.exec(line);need(match&&!Object.hasOwn(fields,match[1]),'duplicate or unreadable native office field');list=match[1];fields[list]=match[2]===undefined?[]:match[2].replace(/^'(.*)'$/,'$1')}
  need(path==='/content/locations/'+fields.slug+'.mdx'&&typeof fields.title==='string'&&typeof fields.city==='string'&&typeof fields.region==='string','office country identity changed')
  const country=countryLabel(fields.title);return{path,raw,fields,country:country||null,cities:fields.city.split(' & ').filter(c=>c!=='Remote')}
 })
 need(models.length===11&&new Set(models.map(m=>m.fields.slug)).size===models.length,'native office data inventory changed')
 return models
}
const listingKeys=['absoluteUrl','departments','firstPublished','id','location','offices','title','updatedAt']
function identity(row){
 need(Number.isSafeInteger(row.id)&&row.id>0&&typeof row.title==='string'&&norm(row.title)&&typeof row.location==='string'&&row.location&&Array.isArray(row.departments)&&row.departments.every(s=>typeof s==='string')&&Array.isArray(row.offices)&&row.offices.every(s=>typeof s==='string'),'literal native role identity required')
 need(row.absoluteUrl==='https://job-boards.eu.greenhouse.io/groupon/jobs/'+row.id,'native role account or ID conflict')
}
export function inventory(text){const payload=parseJSON(text);exactKeys(payload,['jobs'],'inventory');need(Array.isArray(payload.jobs)&&payload.jobs.length>0&&payload.jobs.length<=80,'bounded nonempty current cohort required');const seen=new Set();for(const row of payload.jobs){exactKeys(row,listingKeys,'listing');identity(row);need(!seen.has(row.id),'duplicate native role ID');seen.add(row.id)}return payload}
export function parseJSON(text){let value,ast;try{value=JSON.parse(text);ast=parse('('+text+')',{ecmaVersion:'latest'})}catch{need(false,'unreadable whole native JSON')};walk(ast,n=>{if(n.type==='ObjectExpression'){const keys=n.properties.map(p=>p.key.name??p.key.value);need(new Set(keys).size===keys.length,'duplicate native JSON keys')}});return value}
function geography(row){
 const place=label=>{
  const countryWords=[...label.normalize('NFKC').matchAll(writtenWorksiteCountries)].map(match=>writtenCountryNames.get(norm(match[1]).toLowerCase())).filter(Boolean)
  if(/\b(?:worldwide|global|anywhere|multiple locations|APAC|EMEA)\b/i.test(label)||new Set(countryWords).size>1)return{label,country:null,method:'contradictory-or-unqualified-compound-workplace',office:null}
  const literal=label.split(/,\s*|\s+-\s+/).at(-1),explicit=countryLabel(literal.length>3||literal==='USA'||literal==='UAE'?literal:null)
  if(explicit)return{label,country:explicit,method:'literal-native-workplace-country',office:null}
  return{label,country:null,method:'native-workplace-country-unpublished',office:null}
 }
 const placements=row.location.split(';').map(norm).map(place),assignedOffices=row.offices.map(label=>{const original=place(label);if(original.country)return original;const own=placements.filter(p=>p.country&&p.method==='literal-native-workplace-country'&&norm(p.label.slice(0,p.label.lastIndexOf(',')))===label);return own.length===1?{label,country:own[0].country,method:'exact-office-label-to-own-explicit-compound-workplace-country',nativeWorkplace:own[0].label}:original}),countries=[...new Set(placements.map(p=>p.country).filter(Boolean))],assignmentCountries=assignedOffices.map(p=>p.country),unknown=placements.some(p=>!p.country)||assignedOffices.some(p=>!p.country),conflict=assignmentCountries.some(c=>c&&!countries.includes(c)),qualified=!unknown&&!conflict
 return{placements,assignedOffices,countries,unknown,conflict,qualified,cityDictionaryUsed:false,exactCampusEstablished:false,country:qualified&&countries.length===1?countries[0]:null}
}

const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)&&Number.isFinite(Date.parse(value))?value:null
function roleDeclarations(nodes,d){
 const result=[],label=/^(Country|Work Country|Job Country|Country of Employment|Work assignment|Mandatory work assignment|Employer|Hiring Organization|Company)$/i
 for(const node of nodes){
  const direct=/^(Country|Work Country|Job Country|Country of Employment|Work assignment|Mandatory work assignment|Employer|Hiring Organization|Company)\s*(?::|[-\u2013\u2014])\s*(.+)$/i.exec(d.text(node));if(direct)result.push({label:direct[1],value:direct[2]})
  const children=node.children.filter(c=>typeof c!=='string')
  if(node.tag==='tr'&&children.length===2&&['th','td'].includes(children[0].tag)&&children[1].tag==='td'){const name=d.text(children[0]).replace(/:$/,'');if(label.test(name)&&d.text(children[1]))result.push({label:name,value:d.text(children[1])})}
  for(let i=0;i+1<children.length;i++)if(children[i].tag==='dt'&&children[i+1].tag==='dd'){const name=d.text(children[i]).replace(/:$/,'');if(label.test(name)&&d.text(children[i+1]))result.push({label:name,value:d.text(children[i+1])})}
 }
 return result
}
export function detail(text,listing,contract){
 const payload=parseJSON(text);exactKeys(payload,['job'],'detail envelope');const job=payload.job;exactKeys(job,[...listingKeys,'contentHtml','questions'],'detail');identity(job)
 need(equal(Object.fromEntries(listingKeys.map(k=>[k,job[k]])),listing),'listing and complete detail model differ')
 need(typeof job.contentHtml==='string'&&Buffer.byteLength(job.contentHtml)<=1000000&&Array.isArray(job.questions),'whole native criteria and questions required')
 const d=readNativeDocument(job.contentHtml),visible=readVisibleNativeDocument(job.contentHtml,{strict:true}),root=one(d.nodes(n=>n.tag==='root'),'whole role criteria root'),full=d.text(root),employer=d.nodes(n=>n.tag==='p')[0]
 const allCriteriaNodes=[];walk(root,n=>{if(typeof n.tag==='string'&&n.attrs)allCriteriaNodes.push(n)})
 const unsupported=allCriteriaNodes.filter(n=>!criteriaElementNames.has(n.tag)||n.nativeTagUnqualified===true||n.tag!=='a'&&Object.keys(n.attrs).length>0),readable=full.length>=150&&norm(rawText(root))===full&&visible.text(one(visible.nodes(n=>n.tag==='root'),'visible criteria root'))===full&&!unsupported.length&&reviewedCriteriaLinks(root)
 const typed=allCriteriaNodes.filter(n=>Object.entries(n.attrs).some(([k,v])=>/^(?:data-)?(?:country|work-country|job-country|location|workplace|employer|hiring-organization)$/i.test(k)||['itemprop','name','property'].includes(k)&&/(?:country|jobLocation|hiringOrganization|employer)/i.test(v)))
 const firstEmployer=Boolean(employer&&/^Groupon connects\b/.test(d.text(employer))),closed=/\b(?:(?:this|the) (?:job|position|role) (?:is no longer (?:available|active|accepting applications)|(?:has been|is) filled)|no longer accepting applications)\b/i.test(full)
 const published=timestamp(job.firstPublished),publicationDateConflict=job.firstPublished!=null&&!published||published!==null&&Date.parse(published)>Date.now()
 const country=geography(job),declarations=roleDeclarations(allCriteriaNodes,d),employerConflict=declarations.some(m=>/employer|organization|company/i.test(m.label)&&m.value!=='Groupon'),employerReconciled=firstEmployer&&!employerConflict,metadataConflict=employerConflict||declarations.some(m=>/country/i.test(m.label)?!country.countries.includes(countryLabel(m.value)):/assignment/i.test(m.label)?m.value!==job.location&&!country.countries.includes(countryLabel(m.value)):false),qualified=readable&&employerReconciled&&!closed&&!publicationDateConflict&&!typed.length&&!metadataConflict&&country.qualified
 const nativePublication={closed,publicationDateConflict,criteriaReadable:readable,employerReconciled,typedRoleMetadataUnqualified:typed.length>0,countryQualified:country.qualified,qualified}
 const unqualifiedCountry=typed.length>0||metadataConflict||!employerReconciled
 return{jobId:job.id,title:norm(job.title),company:'Groupon',sourceUrl:job.absoluteUrl,link:job.absoluteUrl,applyUrl:PRIMARY+'apply/?job='+job.id,nativePublishedApplyURL:PRIMARY+'apply/?job='+job.id,nativeCanonicalRoleURL:null,nativePublishedRoleURL:job.absoluteUrl,nativePostingID:String(job.id),requisitionId:null,legalEmployer:null,nativeInternalJobID:null,location:job.location,city:null,state:null,country:unqualifiedCountry?null:country.country,locations:country.placements.map(p=>({location:p.label,country:unqualifiedCountry?null:p.country})),nativeWorkplaceCountryModel:country,nativeExplicitDeclarations:declarations,sourceCountryScopeUnresolved:!country.qualified||unqualifiedCountry,sourceWorksiteCountryProof:{...country,qualified:country.qualified&&!unqualifiedCountry,explicitMetadataConflict:metadataConflict,cityDictionaryUsed:false,exactCampusEstablished:false},department:job.departments.length===1?norm(job.departments[0]):null,employmentType:null,remoteStatus:null,minimumQualification:null,preferredQualification:null,experienceRequired:null,requiredSkills:[],postingDate:timestamp(job.firstPublished),nativeFirstPublished:job.firstPublished,nativeUpdatedAt:job.updatedAt,firstEverPublication:null,sourceDatePrecision:timestamp(job.firstPublished)?'second-with-offset':null,closingDate:null,sourceDescription:job.contentHtml,jobDescription:job.contentHtml,nativeWholeCriteriaText:full,nativeWholeCriteriaModel:whole(root),nativeScreeningQuestions:structuredClone(job.questions),nativeRoleIdentityReconciled:true,nativeEmployerReconciled:employerReconciled,nativeRoleCriteriaReconciled:qualified,nativePublication,nativePublishedClosedNotice:closed,nativeSourceRecord:{publisher:{brand:'Groupon',loadingContract:contract},listing,detail:job},sourceRawNativeResponse:text,sourceRawNativeResponseSHA256:sha(text),sourceDetailComplete:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,applicationVisited:false,applicationFormSubmitted:false,activeApplyVerified:false}
}

// Written countries and these explicit aliases provide contradiction evidence
// only. Compatibility-width normalization never promotes an unknown workplace.
// Ordinary street names and ambiguous state abbreviations remain unqualified.
const writtenCountryNames=new Map()
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const country=countryLabel(String.fromCharCode(a,b));if(country&&country.length>2)writtenCountryNames.set(country.normalize('NFKC').toLowerCase(),country)}
for(const [alias,code]of [['US','US'],['USA','US'],['U.S.A.','US'],['U.S.','US'],['United States of America','US'],['UK','GB'],['U.K.','GB'],['UAE','AE'],['U.A.E.','AE']])writtenCountryNames.set(alias.toLowerCase(),countryLabel(code))
const countryNameAlternatives=[...writtenCountryNames.keys()].sort((a,b)=>b.length-a.length).map(value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')).join('|')
const locationPunctuation=String.raw`[,;/|:\r\n\u2022\u00b7\u30fb\u2013\u2014\p{Ps}\p{Pe}]|\s+-\s+`
const writtenWorksiteCountries=new RegExp('(?:^|'+locationPunctuation+')\\s*["\u0027\u201c\u201d\u2018\u2019]?('+countryNameAlternatives+')["\u0027\u201c\u201d\u2018\u2019]?[.!?]?\\s*(?=$|'+locationPunctuation+')','giu')

// The original historical/current descriptions contain only these four whole
// informational paragraph models (company/about/press/DEI and fraud guidance).
// Qualify their full text, subtree and attributes, not an extension or href
// alone. Every other criteria link remains unread and holds that role's full
// description flag; it is never followed as an implicit acquisition route.
// All 37 original current/historical descriptions use this finite passive
// element envelope. Attributes occur only in the reviewed information anchors.
// Unknown controls, media, ancestors, events and styles hold completeness.
const criteriaElementNames=new Set(['root','a','br','div','em','h1','h2','h3','li','ol','p','span','strong','ul'])
const informationBlocks=new Set([
 '326afd01b21223cde48188bc086cd52df60cdcf4fea609549e592507e344b8ce',
 'c35d34b684e6a61b4d5ccfba1470e7d0b2cceee783ea406548217ca78da6ce56',
 'ecbf29e2e3dabfecf997d1d2bd44f152371175a880513e56fbfdc104eb6f2bc8',
 'ea79645dcdf4838a9ce6d4019546f49c6327e84c659888849cd9e434cf087c75',
])
const informationBlock=node=>typeof node==='string'?node.replace(/\s+/g,' ').trim():{tag:node.tag,attrs:node.attrs,children:node.children.map(informationBlock)}
function reviewedCriteriaLinks(root){
 let qualified=true
 const visit=(node,block)=>{
  if(typeof node==='string')return
  if(['p','li'].includes(node.tag))block=node
  if(node.tag==='a'&&(!block||!informationBlocks.has(sha(JSON.stringify(informationBlock(block))))))qualified=false
  for(const child of node.children)visit(child,block)
 }
 visit(root,null);return qualified
}
