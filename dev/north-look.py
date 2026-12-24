"""python dev/north-look.py out.jpg x,z,height,yaw,pitch ...    photographs places in the running game, two to a row"""
import sys,subprocess
from PIL import Image
o,v=sys.argv[1],sys.argv[2:]; a=[]
for i,q in enumerate(v): x,z,h,y,p=q.split(','); a+=[f'{o}.{i}.png',f'view={x},{z},{h},{y},{p}']
print(subprocess.run(['node','dev/shot.mjs',*a],capture_output=True,text=True,encoding='utf8').stdout); W=Image.new('RGB',(1920,540*((len(v)+1)//2)))
for i in range(len(v)): W.paste(Image.open(f'{o}.{i}.png').convert('RGB').resize((960,540)),(i%2*960,i//2*540))
W.save(o,quality=88)
