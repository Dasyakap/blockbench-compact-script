const fs=require('node:fs'),cp=require('node:child_process'),esbuild=require('esbuild');
cp.execFileSync('rustc',['--edition','2021','--target','wasm32-unknown-unknown','--crate-type','cdylib','-C','opt-level=z','-C','panic=abort','-C','strip=symbols','core.rs','-o','core.wasm'],{stdio:'inherit'});
const wasm=fs.readFileSync('core.wasm');
if(WebAssembly.Module.imports(new WebAssembly.Module(wasm)).length)throw Error("Unexpected external import");
const counter=esbuild.buildSync({stdin:{contents:"export {encode} from 'gpt-tokenizer/encoding/o200k_base'",resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'bpe',platform:'browser',target:'es2021',charset:'ascii',minify:true}).outputFiles[0].text;
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const source=read('host.js').replace('/* MODULES */',()=>counter+'\n'+read('bridge.js').replace('WASM_BINARY',wasm.toString('base64')));

fs.writeFileSync('compact_script.js','/* Compact Script 3.0 | bundled gpt-tokenizer:\n'+read('node_modules/gpt-tokenizer/LICENSE')+'\n*/\n'+source);
console.log('Wasm bytes',wasm.length,'Plugin bytes',fs.statSync('compact_script.js').size)
