const fs=require('fs'),assert=require('assert'),vm=require('vm')
const fields={}, document={getElementById:k=>fields[k]??=( {value:k==='frame'?18:.25,setAttribute(a,v){this[a]=v}} )}
let next=null
const context={document,setTimeout:cb=>{next=cb;return 1},clearTimeout:()=>next=null}
vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8').split('<script>')[1].split('</script>')[0],context)
for (let i=0;i<100;i++) {
 fields.frame.value=i;fields.frame.oninput()
 assert.equal(fields.gap.points.split(' ').length,34)
 assert(!fields.gap.points.includes('NaN'))
 assert.equal(fields.time.textContent,((i+1)*.02).toFixed(2)+' s')
}
assert.equal(fields.widthNow.textContent,'0.00 mm')
assert.equal(fields.pairs.textContent,'3 / 3')
fields.toggle.onclick();assert.equal(fields.frame.value,0); next();fields.toggle.onclick();assert.equal(next,null)
fields.toggle.onclick();while(next)next();assert.equal(fields.frame.value,99)
console.log("Replay DOM simulation passed for 100 frames, restart, pause and resume")
vm.runInNewContext(`
const check=resetState();
for(let t=0;t<100;t++){
 const [dx,dy]=[[1,1],[1,-1],[-1,-1],[-1,1],[0,0]][Math.floor(t/20)];
 const held=t>=10&&t<57;
 simulate(check,t%20<10?[dx,dy,-dx,dy]:[0,0,0,0],[held,held]);
 const [,p,e,,done,dwell,obj]=data[t];
 const matches=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-9);
 if(!matches(check.tips,p)||!matches(check.edge,e)||!matches(check.beads,obj.beads)||
    check.states.join()!=obj.states.join()||check.pairs!==done||check.dwell!==dwell)throw Error('practice mismatch '+t)
}
if(!blocked([-.01,0,.01,0],[.01,0,-.01,0],.008))throw Error('crossing missed')
`,context)
console.log("Practice matched the 100 recorded tip, edge, grip, bead and alignment samples")
