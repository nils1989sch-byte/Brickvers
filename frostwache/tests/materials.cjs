'use strict';
// node tests/materials.cjs — a zombie that takes over the pooled materials of a
// burnt-away corpse must be visible when it is hit (no inherited fwBurn=1).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({THREE:require('../game/world/three.min.js'),console,document:{createElement:()=>({getContext:()=>null})},navigator:{}});
vm.runInContext('window=globalThis',context);
for(const n of ['roads','terrain','actors','materials'])vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8'),context,{filename:n+'.js'});
const {uniforms,shared}=vm.runInContext(`(()=>{
 const base=new THREE.MeshStandardMaterial(),make=()=>{const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.BoxGeometry(),base));return g;};
 const a=make();Materials.hit(a);
 const m=a.children[0].material,shader={uniforms:{},vertexShader:'',fragmentShader:''};
 m.onBeforeCompile(shader); // the renderer compiles a material only once
 Materials.dissolve(a,1);Materials.release(a);
 const b=make();Materials.hit(b);
 return {uniforms:shader.uniforms,shared:b.children[0].material===m};
})()`,context);
assert.ok(shared,'the corpse material is reused');
assert.equal(uniforms.fwBurn.value,0,'the next zombie does not inherit the dissolve');
assert.equal(uniforms.fwHit.value,1,'and shows its own hit flash');
console.log('Pooled zombie materials stay visible after a hit.');
