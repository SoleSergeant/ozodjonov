const {chromium}=require('playwright'),fs=require('fs');
const draw=fs.readFileSync(''+__dirname+'/draw.js','utf8');
(async()=>{const b=await chromium.launch(),p=await b.newPage();p.on('pageerror',e=>{console.log(e.message)});await p.setContent('<body></body>');
await p.addScriptTag({content:draw+`
window.bowl=()=>{const v=mk(400,400,4);c=v.getContext('2d');c.fillStyle=G.milk;c.fillRect(0,0,400,400);const X=200,Y=200;
c.lineWidth=1;brush(circ(X,Y,188),G.co,9);brush(circ(X,Y,177),G.co,2.4);brush(circ(X,Y,171),G.tq,1.8);
c.save();c.translate(X,Y);ring(24,122,i=>{const a=i%2?G.tq:G.co;c.fillStyle=a;c.fill(petal(44,12.5));c.fillStyle=G.milk;c.fill(petal(32,7.5));c.fillStyle=i%2?G.co:G.red;c.fill(petal(20,3.8))});ring(24,166,i=>{c.fillStyle=G.co;c.fill(circ(0,0,1.6))});c.restore();brush(circ(X,Y,112),G.co,2.4);return v.toDataURL()};
for(const k of [0,1,2,3])window['plate'+k]=()=>{const v=mk(400,400,3);c=v.getContext('2d');c.fillStyle=G.milk;c.fillRect(0,0,400,400);lagan(200,200,197,k);return v.toDataURL()};
window.pot=()=>{const v=mk(400,400,3);c=v.getContext('2d');c.fillStyle=G.co;c.fillRect(0,0,400,400);c.save();c.translate(200,200);
ring(12,96,i=>{c.fillStyle=G.milk;c.fill(petal(62,20));c.fillStyle=i%2?G.tq:G.co;c.fill(petal(46,12));c.fillStyle=i%2?G.co:G.red;c.fill(petal(26,5))});ring(24,172,i=>{c.fillStyle=G.milk;c.fill(circ(0,0,4))});
c.fillStyle=G.co;c.fill(circ(0,0,84));brush(circ(0,0,84),G.milk,5);ring(10,34,i=>{c.fillStyle=G.milk;c.fill(petal(40,12));c.fillStyle=i%2?G.tq:G.red;c.fill(petal(26,5))});c.restore();return v.toDataURL()};`});
for(const n of ['bowl','pot','plate0','plate1','plate2','plate3'])fs.writeFileSync(__dirname+'/'+n+'.png',Buffer.from((await p.evaluate(n=>window[n](),n)).split(',')[1],'base64'));await b.close()})()
