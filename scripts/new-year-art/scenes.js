const scenes={};
// The suzani cloth, finished on the left, still chalk on the right
scenes.suzani=()=>{const W=1440,H=900;linen(W,H,'#1d1514');
const fin=x=>x<600;
for(let y=0;y<4;y++)for(let x=0;x<6;x++){const X=60+x*250,Y=95+y*250;medallion(X,Y,118,fin(X))}
for(let y=0;y<4;y++)for(let x=0;x<6;x++){const X=185+x*250,Y=-30+y*250;at(X,Y,(x+y)*T/4+T/8,.92,()=>motifs[['anor','gul','bodom','kalampir'][(x*2+y)%4]](X<500))}
const g=c.createLinearGradient(1010,0,1100,0);g.addColorStop(0,'rgba(29,21,20,0)');g.addColorStop(1,'rgba(29,21,20,.86)');c.fillStyle=g;c.fillRect(1010,0,430,900);
// food
dish(330,420,190,0,'plov',.66);dish(610,215,118,1,'olivier',.62);dish(120,200,112,2,'samsa',.74);c.save();c.translate(330,140);food.non(88);c.restore();c.save();c.translate(125,640);food.non(104);c.restore();dish(370,745,120,2,'dry',.7);c.save();c.translate(640,470);food.choynak(62);c.restore();lagan(620,745,112,1);pile(620,745,6,26,'mandarin');piyola(545,560,37,0);piyola(712,372,37,1);piyola(708,612,37,2);piyola(195,850,37,0);piyola(505,60,37,1);
c.save();c.translate(486,628);food.anor(34);c.restore();c.save();c.translate(235,585);food.anor(36,1);c.restore();
};
// A low table, Rishtan blue, ikat kurpacha all round
scenes.piyola=()=>{const W=1440,H=900;c.fillStyle='#5b1220';c.fillRect(0,0,W,H);
const k1=()=>ikat(1000,176,'#f4eee0',['#c2185b','#1c2f86','#f0b429','#127a6b'],.62,6),pad=(cv,x,y,w,h,rot,band)=>{c.save();c.translate(x,y);c.rotate(rot);sh(14,8,'rgba(20,0,5,.6)',()=>{c.fillStyle=band;c.beginPath();c.roundRect(0,0,w,h,16);c.fill()});c.beginPath();c.roundRect(12,12,w-24,h-24,8);c.clip();c.drawImage(cv,0,0,1000,176);
for(let i=60;i<w;i+=118)for(const y of[h*.33,h*.67]){const g=c.createRadialGradient(i,y,1,i,y,46);g.addColorStop(0,'rgba(20,0,10,.42)');g.addColorStop(1,'rgba(20,0,10,0)');c.fillStyle=g;c.fillRect(i-46,y-46,92,92)}c.restore()};
pad(k1(),440,-66,1000,176,0,'#12265f');pad(k1(),440,790,1000,176,0,'#12265f');
// wood and cloth
const X=486,Y=104,w=1010,h=692;sh(26,14,'rgba(20,0,5,.7)',()=>{c.fillStyle='#5a3018';c.beginPath();c.roundRect(X,Y,w,h,14);c.fill()});c.save();c.beginPath();c.roundRect(X,Y,w,h,14);c.clip();for(let i=0;i<500;i++){c.globalAlpha=R()*.25;c.fillStyle=R()<.5?'#8a5128':'#33180a';c.fillRect(X+R()*w,Y+R()*h,rr(80,400),rr(.6,2))}c.globalAlpha=1;for(let i=0;i<44;i++)for(const y of[Y+16,Y+h-16])at(X+22+i*23,y,0,1,()=>{c.fillStyle='#2f1609';c.fill(P('M0-8C6-3 6 3 0 8-6 3-6-3 0-8Z'));c.fillStyle='#a2683a';c.fill(circ(0,0,2))});c.restore();
c.save();c.beginPath();c.rect(X+34,Y+34,w,h-68);c.clip();c.translate(X+34,Y+34);linen(w,h-68,'#f6f1e4',.06);c.lineWidth=2;for(const y of[10,46]){brush(P(`M0 ${y}H1010M0 ${h-68-y}H1010`),G.co,2.4)}for(let i=0;i<40;i++)for(const[y,s]of[[28,1],[h-96,-1]])at(20+i*32,y,0,s,()=>{c.fillStyle=i%2?G.tq:G.co;c.scale(1,s);c.fill(petal(12,5));c.rotate(T/2);c.fill(petal(12,5));c.rotate(T/4);c.fillStyle=G.red;c.fill(petal(9,3));c.rotate(T/2);c.fill(petal(9,3))});c.restore();
dish(905,440,205,0,'plov',.62);
const bowls=[[650,250],[610,440],[660,630],[800,690],[1150,300],[1010,205],[800,200]];bowls.forEach(([x,y],i)=>piyola(x,y,44,i));
dish(1290,240,112,1,'samsa',.74);dish(1370,470,96,2,'olivier',.64);
c.save();c.translate(1420,310);food.non(70);c.restore();c.save();c.translate(545,205);c.restore();pile(588,340,4,20,'mandarin');c.save();c.translate(574,548);food.anor(30,1);c.restore();c.save();c.translate(700,340);food.anor(24);c.restore();
};
scenes.bowl=()=>{const X=200,Y=200;c.fillStyle=G.co;c.fill(circ(X,Y,190));c.fillStyle=G.milk;c.fill(circ(X,Y,185));brush(circ(X,Y,179),G.co,4);brush(circ(X,Y,172),G.tq,1.6);
c.save();c.translate(X,Y);ring(24,122,i=>{const a=i%2?G.tq:G.co;c.fillStyle=a;c.fill(petal(46,12.5));c.fillStyle=G.milk;c.fill(petal(33,7.5));c.fillStyle=i%2?G.co:G.red;c.fill(petal(20,3.8))});c.restore();
let q=c.createRadialGradient(X,Y,100,X,Y,186);q.addColorStop(0,'rgba(60,34,8,.42)');q.addColorStop(.45,'rgba(60,34,8,.2)');q.addColorStop(1,'rgba(60,34,8,0)');c.fillStyle=q;c.fill(circ(X,Y,185));q=c.createLinearGradient(X-130,Y-130,X+130,Y+130);q.addColorStop(0,'rgba(50,25,0,.34)');q.addColorStop(.5,'rgba(50,25,0,0)');q.addColorStop(1,'rgba(255,255,255,.4)');c.fillStyle=q;c.fill(circ(X,Y,185));
q=c.createRadialGradient(X+20,Y+24,10,X,Y,118);q.addColorStop(0,'#fdfbf4');q.addColorStop(.8,'#efe6d0');q.addColorStop(1,'#d9caa9');c.fillStyle=q;c.fill(circ(X,Y,118));brush(circ(X,Y,113),G.co,2);
c.save();c.filter='blur(6px)';c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=9;c.lineCap='round';c.beginPath();c.arc(X,Y,150,.35,1.15);c.stroke();c.restore()};
