import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import makeQR from 'qrcode-generator';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const result=await build({
  absWorkingDir:process.cwd(),
  entryPoints:['main.js'],bundle:true,write:false,loader:{'.glsl':'text'},
  charset:'utf8',legalComments:'inline',format:'iife',target:'es2020',minify:true,
});
const license=await readFile(new URL('../LICENSE',import.meta.resolve('three')),'utf8');
const css=await readFile('ui.css','utf8')+'\n'+await readFile('lab.css','utf8');
const shell=await readFile('shell.html','utf8');
// Encode exactly the visible receiving address at build time. Nothing is
// looked up at playback, and the clipboard reads this same text node.
const address=shell.match(/<code id="btc">([^<]+)<\/code>/)?.[1];
if(!address)throw Error('Missing Bitcoin address.');
const qr=makeQR(0,'M');
qr.addData(address,'Byte');
qr.make();
const svg=qr.createSvgTag({cellSize:6,margin:24,scalable:true});
const html=shell.replace('/*__STYLE__*/',()=>css).replace('<!--__BTC_QR__-->',()=>svg).replace('/*__BUNDLE__*/',()=>
  '/*! Three.js\n'+license+'*/\n'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await Promise.all(['INFALL.html','index.html'].map(file=>writeFile(file,html)));
console.log('INFALL.html and index.html',Buffer.byteLength(html),'bytes');
