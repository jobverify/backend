import {isDeepStrictEqual as same} from 'node:util'
import {need} from './currentErrors.js'
export const taxonomyFields=['department','experience','location']
// Literal class vocabulary from all34 current source-authored listing cards.
// Treat these as raw CMS assignments. A worksite country needs the employer's
// separately declared unit address, and numeric slugs carry no experience range.
const reviewedClasses=new Set([
 'department-civil','department-common','department-exim','department-finance','department-hr','department-it','department-npd','department-plant-maintenance','department-production','department-purchase','department-qa-qc','department-safety','department-systems','department-welding',
 'experience-1-2','experience-2-5','experience-4-7','experience-5-8','experience-54',
 'location-all-units','location-unit-1','location-unit-2','location-unit-j',
])
const selected=values=>values.filter(value=>taxonomyFields.some(field=>value.startsWith(field+'-')))
export function readTaxonomyClasses(card){
 const values=selected(String(card.listingTree?.attrs?.class??'').split(/\s+/))
 need(values.every(value=>reviewedClasses.has(value))&&new Set(values).size===values.length,'unreviewed or duplicate native taxonomy class')
 return values
}
export function readTaxonomyAssignments(cms,classNames){
 const present=taxonomyFields.some(field=>Object.hasOwn(cms,field))
 if(!present){need(classNames.length===0,'native CMS taxonomy assignments missing');return undefined}
 need(same(selected(cms.class_list),classNames),'native CMS taxonomy class association differs from current role/card')
 return Object.fromEntries(taxonomyFields.map(field=>{
  const ids=cms[field],classes=classNames.filter(value=>value.startsWith(field+'-'))
  need(Array.isArray(ids)&&ids.length<=100&&ids.length===classes.length&&ids.every(id=>Number.isSafeInteger(id)&&id>0)&&new Set(ids).size===ids.length,'native CMS taxonomy identifiers/count changed')
  return[field,{ids:structuredClone(ids),classNames:classes}]
 }))
}
