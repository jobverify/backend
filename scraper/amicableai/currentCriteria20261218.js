// Formatting actually present in the reviewed public overview fragments. Unknown
// media, classes and attributes are held because their visible content is unread.
const classes={h2:['text_module_h2'],h3:['text_module_h3','Br'],p:['editor_module_paragraph','yr'],strong:['text_module_text-italic'],em:['text_module_text-italic','Ir'],ul:['list_module_ul','zr'],li:['list_module_list-item','Fr'],ol:['list_module_ol list_module_ol1'],a:['Eo']}
const tags=new Set(['root','h2','h3','b','strong','p','span','br','i','em','ul','li','ol','a'])
export function currentCriteriaNodeQualified(node){
 if(!tags.has(node.tag))return false
 return Object.entries(node.attrs).every(([key,value])=>{
  if(key==='class')return classes[node.tag]?.includes(value)===true
  if(key==='style')return true // The enclosing collector checks every declaration.
  if(key==='dir')return ['h2','h3','p'].includes(node.tag)&&value==='ltr'
  if(key==='value')return node.tag==='li'&&/^[1-9]\d*$/.test(value)
  if(key==='start')return node.tag==='ol'&&/^[1-9]\d*$/.test(value)
  if(key==='href')return node.tag==='a'&&/^mailto:[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
  return false
 })
}
