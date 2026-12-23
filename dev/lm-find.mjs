// lm helper: which building prisms contain / sit near each landmark coordinate
import fs from 'node:fs';
const b=JSON.parse(fs.readFileSync('public/world/buildings.json')),m=JSON.parse(fs.readFileSync('public/world/meta.json'));
const pts=process.argv[2]?{arg:process.argv.slice(2).map(Number)}:{townhall:[-234,120],council:[-190,43],dome:[-188,36],bigbrum:[-306,-15],stphilip:[88,-73],bt:[-276,-338],hom:[-472,125],chamb:[-277,67],stmartin:[463,398],rotunda:[313,248]};
const inP=(p,x,z)=>{let c=false;for(let i=0,n=p.length/2,j=n-1;i<n;j=i++){const a=p[i*2],b=p[i*2+1],e=p[j*2],d=p[j*2+1];if((b>z)!==(d>z)&&x<(e-a)*(z-b)/(d-b)+a)c=!c;}return c;};
for(const k in pts){const [x,z]=pts[k];console.log('##',k,x,z);b.forEach((o,i)=>{const p=o.p.slice(0,o.n[0]*2);let d=1e9;for(let j=0;j<p.length;j+=2)d=Math.min(d,Math.hypot(p[j]-x,p[j+1]-z));const inn=inP(p,x,z);if(inn||d<14)console.log(i,inn?'IN':'near '+d.toFixed(0),'y',(o.y0-m.base).toFixed(2),(o.y1-m.base).toFixed(2),'g',(o.g-m.base).toFixed(2),m.styles[o.s],'rings',o.n.join(),'r',o.r,'f',o.f,inn||d<6?JSON.stringify(o.p):'')});}
