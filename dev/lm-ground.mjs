// lm helper: surface codes + ground heights round a point, exactly as the game sees them: node dev/lm-ground.mjs x z half step
import fs from 'node:fs'; import zlib from 'node:zlib';
const m=JSON.parse(fs.readFileSync('public/world/meta.json'));
const hb=zlib.gunzipSync(fs.readFileSync("public/world/height.binz")),h16=new Uint16Array(new Uint8Array(hb).buffer);
export function ground(x,z){let a=(x-m.x0)/m.cell,b=(z-m.z0)/m.cell,i=a|0,j=b|0,u=a-i,v=b-j,r=m.nx+1,k=j*r+i,p=h16[k]/500,q=h16[k+1]/500,s=h16[k+r]/500,t=h16[k+r+1]/500;return u>v?p+u*(q-p)+v*(t-q):p+v*(s-p)+u*(t-s);}
// tiny PNG reader (8 bit, non-interlaced)
const png=fs.readFileSync('public/world/mask.png');let o=8,w,h,ct,id=[];while(o<png.length){const l=png.readUInt32BE(o),t=png.toString('ascii',o+4,o+8),d=png.subarray(o+8,o+8+l);if(t==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);ct=d[9];if(d[8]!==8)throw 'depth '+d[8];}if(t==='IDAT')id.push(d);o+=12+l;}
const bpp=ct===2?3:ct===6?4:1,raw=zlib.inflateSync(Buffer.concat(id)),px=Buffer.alloc(w*h*bpp),st=w*bpp;for(let y=0,p=0;y<h;y++){const f=raw[p++];for(let x=0;x<st;x++,p++){const a=x>=bpp?px[y*st+x-bpp]:0,b=y?px[(y-1)*st+x]:0,c=x>=bpp&&y?px[(y-1)*st+x-bpp]:0;let v=raw[p];if(f===1)v+=a;else if(f===2)v+=b;else if(f===3)v+=(a+b)>>1;else if(f===4){const q=a+b-c,A=Math.abs(q-a),B=Math.abs(q-b),C=Math.abs(q-c);v+=A<=B&&A<=C?a:B<=C?b:c;}px[y*st+x]=v;}}
export const surface=(x,z)=>px[((((z-m.z0)*2)|0)*w+(((x-m.x0)*2)|0))*bpp];
if(process.argv[2]){const [x,z,r,s]=process.argv.slice(2).map(Number);for(let Z=z-r;Z<=z+r;Z+=s){let a='',b='';for(let X=x-r;X<=x+r;X+=s){a+='#.:"=~'[surface(X,Z)]??'?';b+=(ground(X,Z)).toFixed(1).padStart(5);}console.log(Z.toFixed(0).padStart(5),a,process.argv[6]?'':b);}}
