"""Finds the sun in the sky picture, and turns the sky so that it stands where a Birmingham spring afternoon has it."""
import numpy as np, json, math
b=open("data/scans/sky.hdr","rb").read(); i=b.index(b"\n\n")+2; j=b.index(b"\n",i); h,w=int(b[i:j].split()[1]),int(b[i:j].split()[3]); p=j+1; im=np.zeros((h,w,4),"u1")
for y in range(h):
    p+=4
    for c in range(4):
        x=0
        while x<w:
            n=b[p]; p+=1
            if n>128: im[y,x:x+n-128,c]=b[p]; p+=1; x+=n-128
            else: im[y,x:x+n,c]=np.frombuffer(b[p:p+n],"u1"); p+=n; x+=n
L=im[...,:3].max(2)*np.exp2(im[...,3].astype(float)-136); y,x=np.unravel_index(L.argmax(),L.shape); m=L>L.max()*.5; ys,xs=np.nonzero(m)
u,v=(xs.mean()+.5)/w,(ys.mean()+.5)/h; el=math.pi*(.5-v)
# three.js equirect: direction -> u = atan2(z,x)/2pi + .5
az=(u-.5)*2*math.pi; want=math.radians(90+28)   # x east, z south: 90 deg = south, then on towards west
print("size",w,h,"sun el",math.degrees(el),"az",math.degrees(az),"peak",L.max(),"mean",L.mean())
json.dump(dict(dir=[math.cos(want)*math.cos(el),math.sin(el),math.sin(want)*math.cos(el)],turn=want-az),open("pipeline/sun.json","w")); print(open("pipeline/sun.json").read())
