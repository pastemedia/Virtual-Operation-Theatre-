const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync('apps/dashboard/client.js','utf8');
const decode=vm.runInNewContext(code.slice(code.indexOf('function decodeSurface'),code.indexOf('async function engineStep'))+';decodeSurface');
const old={tick:1,um:Array(187).fill(0)};
const patch={base:1,tick:2,patch:[]};
assert.equal(decode(patch,old),old.um);
const changed=decode({...patch,patch:[0,-2,186,32767]},old);
assert.equal(changed[0],-2);assert.equal(changed[186],32767);assert.equal(old.um[0],0);
for(const bad of [{base:0},{tick:5},{patch:[187,0]},{patch:[2,1,1,0]},{patch:[2,3,2,4]},
 {patch:[1]},{patch:[5,-32769]},{patch:[0,NaN]},{patch:[0,'0']},{um:old.um}]){
 assert.throws(()=>decode({...patch,...bad},old));
}
assert.throws(()=>decode(patch,null));
assert.throws(()=>decode({um:[0]},null));
console.log('PASS previous mesh identity, immutable updates and invalid patch rejection');
