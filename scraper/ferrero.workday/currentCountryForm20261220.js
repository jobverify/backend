// Reviewed native listing GET form, observed 2026-12-20. BEF decoration and
// unchecked facet dictionaries do not become additional successful controls.
export const CURRENT_COUNTRY_FORM_ATTRIBUTES={
 class:'views-exposed-form bef-exposed-form form-jobs-facets',
 'data-bef-auto-submit':'','data-bef-auto-submit-delay':'500',
 'data-bef-auto-submit-minimum-length':'3','data-bef-auto-submit-full-form':'',
 'data-drupal-selector':'views-exposed-form-jobs-jobs',action:'/int/en/jobs',
 method:'get',id:'views-exposed-form-jobs-jobs','accept-charset':'UTF-8',
}
export function qualifyCurrentCountryControls(form,inputs){
 if(inputs.length<3||inputs.length>256)return false
 const walk=node=>[node,...node.children.filter(c=>typeof c!=='string').flatMap(walk)]
 if(walk(form).some(n=>Object.hasOwn(n.attrs,'disabled')||n.attrs['aria-disabled']==='true'))return false
 const ordinary=inputs.filter(n=>n.attrs.type!=='checkbox').map(n=>({type:n.attrs.type||'text',name:n.attrs.name??null,value:n.attrs.value??null}))
 if(JSON.stringify(ordinary)!==JSON.stringify([{type:'submit',name:null,value:'Apply'},{type:'text',name:'search_country',value:''}]))return false
 const names=new Set
 for(const n of inputs){
  if(n.attrs.name){if(names.has(n.attrs.name))return false;names.add(n.attrs.name)}
  if(n.attrs.type!=='checkbox')continue
  const match=n.attrs.name?.match(/^(country|job_function|type_of_contract|career_stage|place_of_work)\[(.+)\]$/)
  if(!match||match[2].includes('[')||match[2].includes(']')||n.attrs.value!==match[2]||match[2].trim()!==match[2]||match[2].length>200||[...match[2]].some(c=>c.codePointAt(0)<32||c.codePointAt(0)===127))return false
 }
 return names.has('country[India]')
}
