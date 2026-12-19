import {readNativeDocument,readNativeAttributeTokens} from '../../scraper-support/utils/activeNativeHtml.js'
import {need,sha} from './currentRead20261219.js'
const inputValue=/(\svalue\s*=\s*)(["'])([\s\S]*?)\2/gi
const elideValue=(opening,pattern,marker,required)=>{const matches=[...opening.matchAll(pattern)];need(required?matches.length===1:matches.length<=1,'native data attribute context changed');return matches.length?opening.replace(matches[0][0],matches[0][1]+matches[0][2]+marker+matches[0][2]):opening}

// This entire known login carrier remains unqualified, unused raw evidence.
// Its action and input values are opaque data: never parsed as protected
// parameters, compared, validated, followed, decoded, generated or reused.
// The finite non-value markup still rejects introduced executable carriers.
export function nativeContext(text){
 const doc=readNativeDocument(text,{sourceRanges:true}),nodes=doc.nodes(n=>n.tag==='input'&&Object.hasOwn(n.attrs,'value'))
 const forms=[...text.matchAll(/<form\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)].filter(m=>readNativeAttributeTokens(m[0].slice(5,-1)).some(([name,value])=>name==='id'&&value==='frmSMSiteLoginAccount'))
 need(forms.length===1,'native known login carrier context changed');const form=forms[0],attrs=Object.fromEntries(readNativeAttributeTokens(form[0].slice(5,-1))),end=text.indexOf('</form>',form.index+form[0].length)
 need(attrs.method==='post'&&attrs.style==='visibility:hidden'&&attrs['aria-hidden']==='true'&&Object.hasOwn(attrs,'action')&&end>=0,'native unqualified login carrier context changed')
 const inner=text.slice(form.index+form[0].length,end);need(!/<form\b/i.test(inner),'native nested login carrier context changed')
 let count=0;const skeleton=elideValue(form[0],/(\saction\s*=\s*)(["'])([\s\S]*?)\2/gi,'!UNQUALIFIED_LOGIN_ACTION!',true)+inner.replace(/<input\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,opening=>{count++;return elideValue(opening,inputValue,'!UNQUALIFIED_LOGIN_INPUT!',false)})+'</form>'
 const patches=[{start:form.index,end:end+7,value:'!UNQUALIFIED_HIDDEN_LOGIN_FORM!'},...nodes.map(n=>({start:n.sourceStart,end:n.sourceOpenEnd,value:elideValue(text.slice(n.sourceStart,n.sourceOpenEnd),inputValue,'!UNQUALIFIED_INPUT_DATA!',true)}))].sort((a,b)=>b.start-a.start)
 let context=text;for(const p of patches)context=context.slice(0,p.start)+p.value+context.slice(p.end)
 return{doc,sha256:sha(context),inputDataSlots:nodes.length,loginForm:{carrierSHA256:sha(skeleton),inputCarriers:count,qualified:false}}
}
