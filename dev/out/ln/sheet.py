import sys
from PIL import Image
# python sheet.py prefix cols out names...
pre,cols,out,*n=sys.argv[1:];cols=int(cols);ims=[Image.open(f'{pre}{a}.jpg') for a in n];w=1920//cols;h=w*9//16
o=Image.new('RGB',(1920,h*((len(n)+cols-1)//cols)))
for k,i in enumerate(ims): o.paste(i.resize((w,h),Image.LANCZOS),((k%cols)*w,(k//cols)*h))
o.save(out,quality=90)
