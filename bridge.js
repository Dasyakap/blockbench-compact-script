  const core = new WebAssembly.Instance(new WebAssembly.Module(
    Uint8Array.from(atob('WASM_BINARY'),c=>c.charCodeAt(0))
  )).exports;
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  function rust(op,input) {
    const bytes=encoder.encode(input);
    if(bytes.length>65536)throw Error('Input too long');
    const ptr=core.reserve(bytes.length);
    new Uint8Array(core.memory.buffer,ptr,bytes.length).set(bytes);
    const start=core.execute(op);
    const s=decoder.decode(new Uint8Array(core.memory.buffer,start,core.length()));
    if(s==='!error')throw Error('Invalid numeric data');
    return s;
  }
  const tokens=s=>bpe.encode(s,{disallowedSpecial:new Set()}).length;
  function compact3(text) {
    // Keep v2 decode semantics. V3 joins names with the packed coordinate field.
    return ultra(text).split('\n').map(line=>{
      const m=/^(\s*):([\w.-]+) (~\d+)(.*)$/.exec(line);
      if(!m)return line;
      return m[1]+m[2]+m[3]+m[4].replace(/^ uv=~/,'/');
    }).join('\n');
  }
  function unpack3(raw) {
    return raw.replace(/^(\s*)([\w.-]+)(~\d+)(?:\/(\d+))?(?=\s|$)/,
      (_,pad,name,coords,uv)=>pad+':'+name+' '+coords+(uv?' uv=~'+uv:''));
  }
  function canonical(s) {
    return s.split('\n').map(l=>{
      const m=/^(\s*c \S+ \S+ \S+)(.*)$/.exec(l);
      return m?m[1]+' '+m[2].trim().split(/\s+/).sort().join(' '):l;
    }).join('\n');
  }
  function choose(source){
    const expected=canonical(source);
    let best={name:'Classic',text:source,n:tokens(source)};
    const scores=['Classic '+best.n];
    for(const name of ['tiny','dense','ultra','v3']){
      try{
        const text=pack(source,name);
        if(canonical(expand(text))!==expected)continue;
        const n=tokens(text);
        scores.push(name+' '+n);
        if(n<best.n)best={name,text,n};
      }catch(e){console.warn('Compact Script skipped '+name,e.message)}
    }
    return {...best,scores};
  }
  const baselines=new WeakMap();
  function capture(){
    const lines=new Map(),path=[];
    const body=buildScript({scope:'all',uv:'all',anim:false});
    for(const row of body.split('\n').filter(Boolean)){
      const depth=row.match(/^ */)[0].length/2;
      path.length=depth;
      const [type,name]=row.trim().split(' ');
      if(type==='g')path.push(row);
      else lines.set(name,[...path,row]);
    }
    return lines;
  }
  function remember(){
    if(!Project)return;
    const b=capture();
    baselines.set(Project,b);
    Blockbench.showQuickMessage('Snapshot: '+b.size+' cubes',2500);
  }
  function delta(before,after){
    const lines=[],stack=[];
    for(const [name,now] of after) {
      if(before.get(name)?.join('\n')===now.join('\n'))continue;
      let i=0;
      while(i<now.length-1 && stack[i]===now[i])i++;
      stack.length=i;
      for(;i<now.length-1;i++){lines.push(now[i]);stack.push(now[i]);}
      lines.push(now[now.length-1]);
    }
    return lines.join('\n');
  }
  function changes(){
    const before=baselines.get(Project);
    if(!before)return Blockbench.showQuickMessage('Use Compact Snapshot first',3000);
    const after=capture(),text=delta(before,after);
    const missing=Array.from(before.keys()).filter(x=>!after.has(x)).length;
    if(!text)return Blockbench.showQuickMessage('No new or edited cubes. Removed: '+missing,3500);
    copyText(choose(text).text,' | Removed cubes omitted: '+missing);
  }
  function compare(){
    if(!Project)return;
    const source=buildScript({scope:'all',uv:'all',anim:true});
    if(!source)return Blockbench.showQuickMessage('Nothing to export',2000);
    const result=choose(source);
    new Dialog({id:'compact_tokens',title:'Compact Tokens · o200k_base',
      lines:[...result.scores.map(x=>'<div>'+esc(x)+'</div>'),'<b>Auto: '+result.name+' ('+result.n+')</b>'],
      buttons:['Copy best','Cancel'],onConfirm(){copyText(result.text)}
    }).show();
  }
