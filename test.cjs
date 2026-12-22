// Offline codec tests. Run with node test.cjs [folder-with-models]
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const assert = require('node:assert/strict');
const ctx = {atob,TextEncoder,TextDecoder,console,Outliner:{elements:[]}, Plugin:{register(){}}};
const source = fs.readFileSync(path.join(__dirname,'compact_script.js'),'utf8');
vm.runInNewContext(source.replace('  Plugin.register', '  globalThis.api={pack,expand,emitTree,fromBB,emitAnims,choose,tokens,delta};\n  Plugin.register'),ctx);
const {pack,expand,emitTree,fromBB,emitAnims}=ctx.api;
const classic='g panel 0,0,0\n  c button 0,1,2 3,4,5 n=- e=0,0,1,1 s=0,0,1,1 w=0,0,1,1 u=0,0,1,1 d=0,0,1,1';
function normalized(s) {
  return s.split('\n').map(l=>{
    if (!l.trim().startsWith('c ')) return l;
    const parts=l.trim().split(' '), kv={};
    for(const arg of parts.slice(4)){const [key,value]=arg.split('=');kv[key]=value}
    return [l.match(/^ */)[0],...parts.slice(0,4),kv];
  });
}
function test(s){
  assert.deepEqual(normalized(expand(pack(s,'auto'))),normalized(s));assert.deepEqual(normalized(expand(pack(s,'v3'))),normalized(s));const tiny=pack(s,'ultra'); assert.deepEqual(normalized(expand(pack(s,'dense'))),normalized(s)); assert.deepEqual(normalized(expand(pack(s,'tiny'))),normalized(s));
  assert.deepEqual(normalized(expand(tiny)),normalized(s));
  assert.equal(expand(s),s);
  assert.equal(pack(s,'classic'),s);
  return tiny;
}
test(classic);
const demo=fs.readFileSync(path.join(__dirname,'spin.txt'),'utf8').trim().replace(/\r/g,'');
const motion=expand(demo);
assert.match(motion,/rotor rot 0:0,0,0 1:0,180,0 2:0,360,0/);
assert.match(motion,/rotor pos 0:0,0,0 1:0,2,0 2:0,0,0/);
assert.match(test(motion),/rotor roty 0:0 1:180 2:360/);
assert.throws(()=>expand('a test 1 loop\n  bone posz 0:1 1:bad'));
const grid=expand(':key 1 9 2 2 9.4 3 *10x1.4 *4z1.4');
assert.match(test(grid),/\*10x1.4 \*4z1.4/);
test(grid.replace('key_23 ','special '));
test('g test 1,2,3\n  c roty 0,0,0 3,2,1');
test('c detail 0.001,5,0 10.002,15,12 n=0,12,255,8@90');
assert.equal(expand(':leg 1 0 1 3 8 3 mx=8 mz=8').split('\n')[3],'c leg_4 13,0,13 15,8,15');
assert.equal(expand('!10\n:r 0 0 0 10 10 10 *4x20').split('\n')[3],'c r_4 6,0,0 7,1,1');
assert.throws(()=>expand(':a 1 2 3 4 5 6 *512x1 *512y1'));
assert.throws(()=>expand(':a 1 2 3 4 5 6 @0'));
assert.throws(()=>expand(':a 1 2'));
assert.equal(expand(': 0 0 0 1 1 1\n:box1 2 2 2 3 3 3').split('\n')[0],'c box2 0,0,0 1,1,1');
console.log('Codec tests passed');
if(require.main===module && process.argv[2]){
  const folder=process.argv[2];
  for(const file of fs.readdirSync(folder).filter(x=>x.endsWith('.bbmodel'))){
    const m=fromBB(JSON.parse(fs.readFileSync(path.join(folder,file),'utf8')));
    const out=[];
    emitTree(m.tree,0,'all',m.single,out);
    emitAnims(m.anims,out);
    const s=out.join('\n'), tiny=test(s);
    console.log(file,s.length,tiny.length);
  }
}
module.exports={...ctx.api,test,emitTree,fromBB,emitAnims,expand};




