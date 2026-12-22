const {test,emitTree,fromBB,expand,pack,tokens,choose,delta}=require('./test.cjs')
const fs=require('fs'),assert=require('node:assert/strict'),ref=require('gpt-tokenizer/encoding/o200k_base');
const count=x=>{const n=tokens(x);assert.equal(n,ref.encode(x).length);return n}
const stats=[]
function check(name,s){
  const ultra=test(s),best=choose(s)
  const sizes=['classic','tiny','dense','ultra','v3'].map(mode=>count(pack(s,mode)))
  assert.equal(best.n,Math.min(...sizes))
  stats.push([name,...sizes,best.n])
}
if(process.argv[2]){
  for(const [name,p] of Object.entries(JSON.parse(fs.readFileSync(process.argv[2],'utf8').trim()))){
    const data=JSON.parse(fs.readFileSync(p,'utf8')),m=fromBB(data)
    for(const mode of ['all','none']){
      const out=[];emitTree(m.tree,0,mode,m.single,out)
      assert.equal(out.filter(x=>x.trim().startsWith('c ')).length,data.elements.length)
      check(name+'_'+mode,out.join('\n'))
    }
  }
}
check('desk',expand('g desk 8,0,8\n  :top 0 8 0 16 9 16 uv=0,0,2,2\n  :leg 1 0 1 3 8 3 mx=8 mz=8\n  :key 1 9 2 2 9.4 3 *10x1.4 *4z1.4'))
check('animation',expand(fs.readFileSync('spin.txt','utf8').trim()))
check('mirror',expand(':foot 0 0 0 1 1 1 mx=8'))
const ring=expand(':rim -1 0 -1 1 2 1 ring=8,6')
assert.equal(ring.split('\n').length,8)
assert.equal(ring.split('\n')[2],'c rim_3 -1,0,-7 1,2,-5 r=y90')
assert.throws(()=>expand(':bad 0 0 0 1 1 1 ring=999,3'))
check('ring',ring)
const b=new Map([['x',['g a 0,0,0','  c x 0,0,0 1,1,1']]])
assert.equal(delta(b,b),'')
assert.equal(delta(new Map(),b),b.get('x').join('\n'))
let seed=7
for(let i=0;i<250;i++){
 const v=Array.from({length:6},()=>((seed=(seed*16807)%2147483647)%120000-1000)/1000)
 const line='c box_'+i+' '+v.slice(0,3)+' '+v.slice(3)+' n=0,1,2,3'
 assert.equal(expand(pack(line,'v3')),line)
}
console.log(stats.map(a=>a.join(' ')).join('\n'))
if(process.argv[2])for(const mode of ['all','none'])console.log(mode,stats.filter(a=>a[0].endsWith('_'+mode)).reduce((a,b)=>a.map((n,j)=>n+b[j+1]),[0,0,0,0,0,0]))
console.log("All checks passed")

