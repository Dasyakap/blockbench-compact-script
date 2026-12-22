// Mock only the host objects exercised by this example.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const actions={}, elements=[],groups=[],messages=[];
let plugin,dialog;
class Node {
  constructor(data){Object.assign(this,data)}
  extend(data){Object.assign(this,data)}
  addTo(parent){this.parent=parent}
}
class Group extends Node {static all=groups;init(){groups.push(this);return this}}
class Cube extends Node {
  init(){elements.push(this);this.faces={};for(const k of ['north','east','south','west','up','down'])this.faces[k]={};return this}
  mapAutoUV(){}
}
const ctx={atob,TextEncoder,TextDecoder,console,
  Plugin:{register(id,p){plugin=p}},Group,Cube,
  Action:class{constructor(id,opts){actions[id]=opts.click}delete(){}},
  MenuBar:{addAction(){}},Dialog:class{constructor(opts){dialog=opts}show(){}},
  Project:{},Undo:{initEdit(snapshot){this.before=snapshot},finishEdit(label,snapshot){this.after=snapshot}},Canvas:{updateAll(){}},updateSelection(){},
  Outliner:{elements},Texture:{all:[]},Animator:{animations:[]},
  Blockbench:{showQuickMessage(s){messages.push(s)}}
};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'compact_script.js'),'utf8'),ctx);
plugin.onload();
actions.compact_apply();
const apply=code=>dialog.onConfirm({code});
apply('!10 1,2,3,4\ng desk 0,0,0\n  :leg 10 0 10 30 80 30 mx=80 mz=80 @0 n=-');
assert.equal(elements.length,4);
assert.equal(ctx.Undo.before.groups.length,0);
assert.equal(ctx.Undo.after.groups.length,1);
assert.notEqual(ctx.Undo.after.groups,groups);
assert.equal(elements[3].parent,groups[0]);
assert.equal(elements[3].from.join(','),'13,0,13');
assert.equal(elements[3].faces.north.texture,null);
assert.equal(elements[3].faces.up.uv.join(','),'1,2,3,4');
apply('c leg 1,0,1 3,9,3');
assert.equal(elements[0].to[1],9);
apply(':x 1 2 3 4 5 6\n:bad 1');
assert.equal(elements.length,4);
assert.match(messages.at(-1),/Line 2/);
plugin.onunload();
console.log('Mock Apply passed');
