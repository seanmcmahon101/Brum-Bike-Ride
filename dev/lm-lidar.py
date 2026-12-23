# lm helper: print lidar heights (metres above game base 103) on a 1 m grid: lm-lidar.py x z half [last|first|ground] [step]
import sys; sys.path.insert(0,'pipeline')
from common import *
x,z,r=map(float,sys.argv[1:4]); k=sys.argv[4] if len(sys.argv)>4 else 'first'; s=int(sys.argv[5]) if len(sys.argv)>5 else 1
a=lidar(k); i,j,r=int(x-X0),int(z-Z0),int(r)
print('x from',X0+i-r,'z from',Z0+j-r,'step',s)
for q in range(j-r,j+r+1,s): print('%6.0f |'%(Z0+q),' '.join('%3.0f'%(v-103) if v==v else ' . ' for v in a[q,i-r:i+r+1:s]))
