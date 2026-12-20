import {fileURLToPath} from 'node:url'
import {runCurrentBoloform} from './currentNative20261220.js'
import candidate from './catalog-candidate.json' with {type:'json'}

export const SOURCE='boloform',COMPANY='Boloform'
export const FIRST_PARTY_ROOT_URL='https://www.boloform.se/'
export const PROVIDER_METADATA={...candidate,modulePath:fileURLToPath(import.meta.url)}
export const createBoloformScraper=(defaults={})=>({run(options={}){return runCurrentBoloform(options,defaults)}})
export const run=async(options={})=>createBoloformScraper().run(options)
if(process.argv[1]?.replaceAll('\\','/').endsWith('/scraper/boloform/script.js')){
 try{await run()}catch(error){console.error(error.code+': '+error.message);process.exitCode=1}
}
