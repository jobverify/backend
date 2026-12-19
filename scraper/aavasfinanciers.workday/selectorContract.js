import {parse} from 'acorn'
import {createHash} from 'node:crypto'

const need=(ok,message)=>{
  if(!ok)throw Object.assign(new Error('Aavas native careers: native selector '+message),{
    code:'AAVAS_NATIVE_CONTRACT_UNAVAILABLE',softFailure:true,failureKind:'parser_or_contract_error',abortRetries:true,
  })
}
const identifier=(node,name)=>node?.type==='Identifier'&&node.name===name
const literal=(node,value)=>node?.type==='Literal'&&node.value===value
const member=(node,object,property)=>node?.type==='MemberExpression'&&!node.computed
  &&identifier(node.object,object)&&identifier(node.property,property)
const callMember=(node,object,property,args)=>node?.type==='CallExpression'
  &&member(node.callee,object,property)&&node.arguments.length===args.length
  &&node.arguments.every((argument,index)=>args[index](argument))
const declaration=node=>node?.type==='VariableDeclaration'&&node.declarations.length===1
  &&node.declarations[0].id.type==='Identifier'?node.declarations[0]:null
const template=(node,text,variables)=>node?.type==='TemplateLiteral'
  &&node.quasis.length===text.length&&node.quasis.every((q,index)=>q.value.cooked===text[index])
  &&node.expressions.length===variables.length&&node.expressions.every((n,index)=>identifier(n,variables[index]))
const fingerprint=node=>createHash('sha256').update(JSON.stringify(node,(key,value)=>['start','end','raw'].includes(key)?undefined:value)).digest('hex')
// These two current published functions select branch records by branch_state,
// preserve native branch IDs/names, and associate the select with its row index.
const reviewedBranches={
  handleChangeStateJoinTeam:'fea7cc25227b494a1c07e1d85c0de0eb8be4bd7d66623de14cfd82fdda72c51d',
  getCityListJoinPage:'db26156f42a99fa8f0a1fdaa994f13df9c124c91c986a49612ca4cc2a043b0d4',
}

export function inspectAavasSelector(source){
  let ast
  try{ast=parse(source,{ecmaVersion:'latest',sourceType:'script'})}catch{need(false,'is not valid JavaScript')}
  const names=[...Object.keys(reviewedBranches),'handleChangeCityJoinTeam'],functions=new Map()
  for(const name of names){
    const matches=ast.body.filter(n=>n.type==='FunctionDeclaration'&&n.id?.name===name)
    need(matches.length===1,'has no unique '+name);functions.set(name,matches[0])
  }
  // An appended reassignment cannot replace a reviewed global event handler.
  const stack=[ast]
  while(stack.length){
    const node=stack.pop()
    if(node.type==='AssignmentExpression'||node.type==='UpdateExpression'){
      const target=node.left||node.argument
      need(!(target?.type==='Identifier'&&names.includes(target.name))
        &&!(target?.type==='MemberExpression'&&names.includes(target.property?.name??target.property?.value)), 'handler is reassigned')
    }
    if(node.type==='VariableDeclarator')need(!names.includes(node.id?.name),'handler has a competing binding')
    for(const value of Object.values(node))for(const child of Array.isArray(value)?value:[value]){
      if(child&&typeof child==='object'&&typeof child.type==='string')stack.push(child)
    }
  }
  for(const [name,sha] of Object.entries(reviewedBranches))need(fingerprint(functions.get(name))===sha,'branch selection contract changed')
  const fn=functions.get('handleChangeCityJoinTeam')
  need(!fn.async&&!fn.generator&&fn.params.length===3&&fn.params.every(p=>p.type==='Identifier')
    &&new Set(fn.params.map(p=>p.name)).size===3,'city controller parameters changed')
  const [options,row,job]=fn.params.map(p=>p.name),body=fn.body.body
  need(body.length===3||body.length===4,'city controller statements changed')
  const selected=declaration(body[0]),loop=body[1],item=declaration(loop?.left)
  need(selected?.init?.type==='ArrayExpression'&&selected.init.elements.length===0
    &&loop.type==='ForOfStatement'&&!loop.await&&identifier(loop.right,options)&&item&&!item.init,
  'selected city inventory changed')
  const cities=selected.id.name,option=item.id.name,selection=loop.body?.expression
  need(new Set([options,row,job,cities,option]).size===5&&loop.body.type==='ExpressionStatement'
    &&selection?.type==='LogicalExpression'&&selection.operator==='&&'
    &&member(selection.left,option,'selected')
    &&callMember(selection.right,cities,'push',[n=>member(n,option,'value')]),'selected city values changed')
  let serialized=cities
  if(body.length===4){
    const conversion=declaration(body[2])
    need(conversion&&callMember(conversion.init,cities,'toString',[])
      &&![options,row,job,cities,option].includes(conversion.id.name),'city serialization changed')
    serialized=conversion.id.name
  }
  const last=body.at(-1),actions=last.expression?.expressions
  need(last.type==='ExpressionStatement'&&last.expression.type==='SequenceExpression'&&actions.length===2,'city application actions changed')
  const jqueryTarget=node=>node?.type==='CallExpression'&&identifier(node.callee,'$')&&node.arguments.length===1
    &&template(node.arguments[0],['#country',''],[row])
  const action=(node,method,args)=>node?.type==='CallExpression'&&node.callee.type==='MemberExpression'
    &&!node.callee.computed&&identifier(node.callee.property,method)&&jqueryTarget(node.callee.object)
    &&node.arguments.length===args.length&&node.arguments.every((argument,index)=>args[index](argument))
  need(action(actions[0],'attr',[n=>literal(n,'href'),n=>template(n,['/job-description/','/',''],[job,serialized])])
    &&action(actions[1],'removeClass',[n=>literal(n,'disabled-link')]),'role route or row association changed')
  return {route:'/job-description/{nativeJobId}/{selectedNativeCityIds}',citySerialization:'comma-separated-selected-values'}
}
