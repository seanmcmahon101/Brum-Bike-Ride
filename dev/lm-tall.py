import sys; sys.path.insert(0,'pipeline')
from common import *
import scipy.ndimage as nd
a=np.nan_to_num(lidar('first'))-103
x0,x1,z0,z1,t=map(float,sys.argv[1:6]); i0,i1,j0,j1=int(x0-X0),int(x1-X0),int(z0-Z0),int(z1-Z0)
lab,n=nd.label(a[j0:j1,i0:i1]>t)
for k in range(1,n+1):
    m=lab==k; j,i=np.nonzero(m); v=a[j0:j1,i0:i1][m]
    if len(v)>3: print('blob',len(v),'cells centre',round(i.mean()+x0+.5,1),round(j.mean()+z0+.5,1),'x',i.min()+x0,i.max()+x0,'z',j.min()+z0,j.max()+z0,'max',v.max().round(1),'median',np.median(v).round(1))
