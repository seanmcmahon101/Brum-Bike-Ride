# lm helper: joins pictures into one sheet: out.png cols a b c ...
import sys; from PIL import Image
o,c,*f=sys.argv[1:]; c=int(c); im=[Image.open(f"dev/out/lm-{n}.png").convert("RGB") for n in f]; w,h=im[0].size; s=min(1,1900/(w*c)); W,H=int(w*s),int(h*s); r=-(-len(im)//c); S=Image.new("RGB",(W*c,H*r))
for i,m in enumerate(im): S.paste(m.resize((W,H),Image.LANCZOS),(i%c*W,i//c*H))
S.save(f"dev/out/lm-{o}.png")
