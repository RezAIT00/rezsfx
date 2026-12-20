// Static analysis only. Never import, run, bundle or evaluate the user's code.
import {lstat, readFile, realpath} from 'node:fs/promises';
import {join, posix as path} from 'node:path';
import {parse as javascript} from '@babel/parser';
import {parse as html} from 'parse5';
import {segments} from '../storage.mjs';

const script = /\.(?:m?js|jsx|tsx?)$/i;
const markup = /\.html?$/i;
const eventName = /^[a-zA-Z][\w.:-]{0,79}$/;
const defaults = ['index.html','game.html','src/main.ts','src/main.js','game.js','game.ts','main.js','main.ts','index.js','index.ts'];
const extensions = ['','.js','.mjs','.ts','.jsx','.tsx','/index.js','/index.ts','/index.tsx'];
const functions = new Set(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression','ObjectMethod','ClassMethod']);
const ignored = /^(?:render|draw|update|tick|paint|loop|init|setup|preload|destroy|animate|requestAnimationFrame|constructor)$/i;
const parameters = new Set(['pan','intensity','distance','force','speed','velocity','x','y','z','position','surface','volume','enemy','group','weapon','rel','pos','size','on','amount','gain']);
function label(key) {return key?.name ?? key?.value}
function literal(node) {
  if(node?.type==='StringLiteral')return node.value;
  if(node?.type==='TemplateLiteral'&&!node.expressions.length)return node.quasis[0].value.cooked;
}
function fnName(fn,parent){
  if(fn.id)return fn.id.name;
  if(fn.key)return label(fn.key);
  if(parent?.type==='VariableDeclarator')return parent.id?.name;
  if(parent?.type==='AssignmentExpression')return label(parent.left.property||parent.left);
  if(['ObjectProperty','ClassProperty','JSXAttribute'].includes(parent?.type))return label(parent.key??parent.name);
}
function visit(node,callback,parent=null){
  if(!node?.type)return;
  if(callback(node,parent)===false)return;
  for(const v of Object.values(node)){
    if(Array.isArray(v)){for(const item of v)if(item?.type)visit(item,callback,node)}
    else if(v?.type&&typeof v.type==='string')visit(v,callback,node);
  }
}
function callName(node){return label(node.callee?.property??node.callee)}
function emission(node) {
  if(node.type!=='CallExpression'||node.optional)return;
  const name=callName(node),arg=node.arguments[0];
  if(['emit','trigger','publish','dispatch','broadcast'].includes(name)){
    if(arg?.type==='ObjectExpression'){
      const field=arg.properties.find(p=>label(p.key)==='type');
      return {name:literal(field?.value),payload:arg};
    }
    return {name:literal(arg),payload:node.arguments[1]};
  }
  if(name==='dispatchEvent'&&arg?.type==='NewExpression'&&['Event','CustomEvent'].includes(callName(arg))){
    return {name:literal(arg.arguments[0]),payload:arg};
  }
}
function guardedReturn(s){
  if(s.type!=='IfStatement'||s.alternate)return false;
  const end=s.consequent.type==='BlockStatement'?s.consequent.body.at(-1):s.consequent;
  return ['ReturnStatement','ThrowStatement'].includes(end?.type);
}
function analyze(unit,body,base,offset,context){
  const syntax=javascript(body,{sourceType:'unambiguous',allowReturnOutsideFunction:true,
    plugins:[...(/\.ts$/i.test(unit.file)?[]:['jsx']),...(/\.tsx?$/i.test(unit.file)?['typescript']:[]),'decorators-legacy']});
  const line=unit.text.slice(0,offset).split('\n').length-1;
  const report=(node,name,kind,edit)=>{
    if(typeof name!=='string'||!eventName.test(name)||ignored.test(name))return;
    const location={name,file:unit.file,line:line+node.loc.start.line,kind};
    if(edit)unit.sites.push({...location,from:offset+node.start,to:offset+node.end,edit});else context.covered.push(location);
  };
  visit(syntax.program,(node,parent)=>{
    if(node.type==='CallExpression'&&['on','once','addEventListener','subscribe'].includes(callName(node))){
      const key=literal(node.arguments[0]),handler=node.arguments[1];
      if(key&&eventName.test(key)&&handler){
        const listener=body.slice(handler.start,handler.end);
        if(/\b(?:play|playSound|playSfx|sfx|playAudio|playSample|setMusic)\s*\(/i.test(listener)||
           /(?:^|\/)(?:audio|sound|sfx)(?:[./]|$)/i.test(unit.file)){
          context.listeners?.add(key);
        }
      }
    }
    if(node.type==='StringLiteral'&&/^[a-z]{3,16}$/i.test(node.value))context.literals?.add(node.value.toLowerCase());
    const dep=node.type==='CallExpression'&&node.callee.type==='Import'?node.arguments[0]:
      ['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(node.type)?node.source:null;
    if(dep&&literal(dep)&&node.importKind!=='type'){
      unit.links.push({request:literal(dep),base,from:offset+dep.start+1,to:offset+dep.end-1});
    }
    const emitted=emission(node);
    if(emitted){
      const arg=emitted.payload;
      if(!emitted.name){context.dynamic++;return}
      report(node,emitted.name,'emit',key=>{
        if(arg&&arg.type!=='SpreadElement'){
          // The expression still runs exactly once, and its identity is preserved.
          const value=body.slice(arg.start,arg.end);
          const identity=/\.tsx?$/i.test(unit.file)?'(<T,>(_k:string,v:T)=>v)':'((_,v)=>v)';
          return [offset+arg.start,offset+arg.end,'(Reflect.get(globalThis,"RezSFX")?.tap ?? '+identity+')('+JSON.stringify(key)+',('+value+'))'];
        }
        return [offset+node.start,offset+node.end,'('+signal(key,'{}')+','+body.slice(node.start,node.end)+')'];
      });
    }
    if(!functions.has(node.type)||!node.body)return;
    const name=fnName(node,parent);
    if(!name||node.kind==='get'||node.kind==='set')return;
    const block=node.body;
    let ownSound=false;
    visit(block,n=>{
      if(functions.has(n.type))return false;
      if(['CallExpression','NewExpression','OptionalCallExpression'].includes(n.type)){
        if(/^(?:play(?:Sfx|Sound|Audio|Clip|Effect)|soundEffect|sfx|createOscillator|Audio|triggerSound)$/i.test(callName(n))||
           (callName(n)==='play'&&/audio|sound|sfx|music|howl|rezsfx/i.test(body.slice(n.start,n.callee.end))))ownSound=true;
      }
    });
    if(ownSound){report(node,name,'existing audio');return false}
    const params=node.params.flatMap(p=>{
      if(p.type==='AssignmentPattern')p=p.left;
      if(p.type==='ObjectPattern')return p.properties.filter(v=>v.shorthand).map(v=>v.key?.name);
      return [p.name];
    }).filter(n=>parameters.has(n));
    const options='{'+[...new Set(params)].join(',')+'}';
    if(block.type==='BlockStatement'){
      const first=block.body.find(s=>!guardedReturn(s));
      const at=offset+(first?.start??block.end-1);
      report(node,name,'function',key=>[at,at,';'+signal(key,options)+';']);
    }else{
      report(node,name,'function',key=>[offset+block.start,offset+block.end,
        '('+signal(key,options)+',('+body.slice(block.start,block.end)+'))']);
    }
  });
}
function signal(key,options){return 'Reflect.get(globalThis,"RezSFX")?.play('+JSON.stringify(key)+','+options+')'}

function analyzePage(unit,context){
  const doc=html(unit.text,{sourceCodeLocationInfo:true});
  const base=path.dirname(unit.file);
  function walk(element){
    const attrs=Object.fromEntries((element.attrs??[]).map(a=>[a.name,a.value]));
    if(element.tagName==='base'&&attrs.href!=null)throw Error('Pages with a base href require explicit integration');
    if(element.tagName==='title')context.title=element.childNodes[0]?.value?.slice(0,160)??'';
    if(element.tagName==='script'&&(!attrs.type||/^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(attrs.type))){
      const loc=element.sourceCodeLocation;
      if(unit.insert==null)unit.insert=loc.startOffset;
      if(attrs.src){
        if(/^(?:[a-z]+:|\/\/)/i.test(attrs.src)){context.external++;return}
        const span=loc.attrs.src;
        unit.links.push({request:attrs.src,base,html:true,integrity:attrs.integrity!=null,from:span.startOffset,to:span.endOffset});
      }else{
        const start=loc.startTag.endOffset;
        analyze(unit,unit.text.slice(start,loc.endTag?.startOffset??loc.endOffset),base,start,context);
      }
    }
    for(const child of element.childNodes??[])walk(child);
  }
  walk(doc);
  unit.insert??=doc.childNodes.find(n=>n.tagName==='html')?.sourceCodeLocation?.startTag?.endOffset??unit.text.length;
}

export async function scanProject(root,{entry,sceneOnly}){
  const context={entry:null,units:new Map(),title:'',covered:[],external:0,dynamic:0,warnings:[],literals:new Set(),listeners:new Set()};
  if(sceneOnly)return context;
  const actual=await realpath(root).catch(e=>{if(e.code!=='ENOENT')throw e;return null});
  if(!actual&&!entry)return context;
  if(!actual)throw Error('Project folder does not exist');
  const cache=new Map();
  async function resolveSource(name){
    const parts=segments(name);
    if(parts.some(s=>/^(?:node_modules|vendor|dist|build|coverage|__tests__)$/i.test(s)))return;
    if(!script.test(name)&&!markup.test(name))return;
    if(cache.has(name))return cache.get(name);
    let file=actual,stat;
    for(const part of parts){
      file=join(file,part);
      try{stat=await lstat(file)}catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return;throw e}
      if(stat.isSymbolicLink())throw Error('Project files cannot use symbolic links');
    }
    if(!stat.isFile())return;
    if(await realpath(file)!==file||stat.nlink>1)throw Error('Use regular project files without links');
    if(stat.size>1024*1024)throw Error('Source file exceeds 1 MiB: '+name);
    cache.set(name,file);
    return file;
  }
  if(entry){
    entry=segments(entry).join('/');
    if(!await resolveSource(entry))throw Error('Missing or unsupported project entry: '+entry);
  }else{
    for(const guess of defaults)if(await resolveSource(guess)){entry=guess;break}
    if(!entry)return context;
  }
  context.entry=entry;
  const queue=new Set([entry]);
  let total=0;
  for(const file of queue){
    const text=await readFile(await resolveSource(file),'utf8');
    total+=Buffer.byteLength(text);
    if(total>8*1024*1024||context.units.size>=256)throw Error('Use --entry with a smaller game module (256 files, 8 MiB) or --scene-only to skip scanning.');
    const unit={text,file,links:[],sites:[],html:markup.test(file)};
    context.units.set(file,unit);
    try{
      if(unit.html)analyzePage(unit,context);
      else analyze(unit,text,path.dirname(file),0,context);
    }catch(e){throw Error('Cannot safely inspect '+file+(e.loc?' at line '+e.loc.line:'')+'. Check syntax, script types and base URLs.')}
    for(const link of unit.links){
      const spec=link.request.split(/[?#]/)[0];
      if(/[?&](worker|sharedworker|raw|url)(?:[=&#]|$)/i.test(link.request)||/\.(?:shared)?worker\.[jt]s$/i.test(spec))continue;
      if(!link.html&&!/^\.{1,2}\/|^\/(?!\/)/.test(spec)){context.external++;continue}
      if(!spec||spec.includes('\\')||spec.includes('%')||spec.includes(':')){context.external++;continue}
      const name=path.normalize(path.join(spec.startsWith('/')?'':link.base,spec.replace(/^\/+/,'')));
      if(name.startsWith('../')||name==='..')throw Error('Import leaves the project root');
      if(!script.test(name)&&path.extname(name))continue;
      for(const suffix of extensions){
        if(await resolveSource(name+suffix)){link.target=name+suffix;queue.add(link.target);break}
      }
      if(!link.target)context.warnings.push('Unresolved local script in '+file);
    }
  }
  if(context.dynamic)context.warnings.push('Dynamic event names require explicit hooks: '+context.dynamic);
  if(context.external)context.warnings.push('External scripts left untouched: '+context.external);
  return context;
}

// Clone only modified scripts and the import paths that reach them. Unchanged assets,
// import.meta.url directories and normal document-relative URLs stay in place.
export function instrument(scan,selected,folder){
  if(!scan.entry)return [];
  const dirty=new Set([scan.entry]);
  const changes=new Map();
  for(const u of scan.units.values()){
    const edits=[];
    for(const site of u.sites){
      if(!selected.has(site))continue;
      edits.push(site.edit(site.name));
      dirty.add(u.file);
    }
    changes.set(u.file,edits);
  }
  for(let before=-1;before!==dirty.size;){
    before=dirty.size;
    for(const u of scan.units.values())if(u.links.some(l=>dirty.has(l.target)))dirty.add(u.file);
  }
  const suffix=path.basename(folder);
  if(!/^[a-z0-9][a-z0-9-]{0,48}$/i.test(suffix))throw Error('Use letters, digits or hyphens for the final folder name');
  const twin=file=>file.slice(0,-path.extname(file).length)+'.'+suffix+path.extname(file);
  const copies=[];
  for(const file of dirty){
    const u=scan.units.get(file);
    const edits=changes.get(file);
    const relative=target=>{
      const ref=path.relative(path.dirname(file),target);
      const safe=ref.split('/').map(encodeURIComponent).join('/');
      return safe.startsWith('.')?safe:'./'+safe;
    };
    for(const l of u.links){
      if(!dirty.has(l.target))continue;
      if(l.integrity)throw Error('Cannot replace a script protected by an integrity attribute');
      const requested=l.request.split(/[?#]/)[0];
      const target=twin(l.target);
      const ref=relative(path.extname(requested)?target:target.slice(0,-path.extname(target).length))+
        l.request.slice(requested.length);
      edits.push([l.from,l.to,l.html?'src="'+ref.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"':ref.replaceAll("'","%27").replaceAll('"','%22')]);
    }
    if(file===scan.entry){
      const src=relative(folder+'/rezsfx.js');
      if(u.html)edits.push([u.insert,u.insert,'<script src="'+src+'"></script>\n']);
      else {
        const at=u.text.startsWith('#!')?u.text.indexOf('\n')+1:0;
        edits.push([at,at,'import '+JSON.stringify(src)+';\n']);
      }
    }
    let text=u.text,limit=text.length;
    for(const [a,b,value] of edits.sort((x,y)=>y[0]-x[0]||y[1]-x[1])){
      if(b>limit)throw Error('Overlapping audio hooks in '+file+'. Select one target per action.');
      text=text.slice(0,a)+value+text.slice(b);
      limit=a;
    }
    const check={file,html:u.html,text,links:[],sites:[]};
    const validation={covered:[],external:0,dynamic:0};
    if(u.html)analyzePage(check,validation);else analyze(check,text,path.dirname(file),0,validation);
    copies.push({file:twin(file),text,original:file});
  }
  return copies;
}
