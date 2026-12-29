# Grows the Travel Tree fir: boughs > twigs > needles in 3D, lit by the same fairy lights the app draws.
import numpy as np,cv2,sys
R=np.random.RandomState(12);U=460;SS=2;HH=2.80;X0,X1,V0,V1=-1.24,1.24,-.05,1.15
s=U*SS;Wd,Ht=int((X1-X0)*s),int((V1-V0)*HH*s);px=lambda x,y:((x-X0)*s,(y-V0*HH)*s)
half=lambda v:.05+.95*np.clip(v,0,1)**.92
# lamps: same rule as tree.js
L=[]
for i in range(300):
    v=.035+.95*(i/300)**.66;a=v*9*2*np.pi
    if np.cos(a)<-.12:continue
    L.append((np.sin(a)*half(v)*.9+.030*np.sin(i*12.9),(v+np.cos(a)*(.010+v*.024)+.013*np.sin(i*78.2))*HH))
lm=np.zeros((Ht//8,Wd//8),np.float32)
for q in L:x,y=px(*q);cv2.circle(lm,(int(x/8),int(y/8)),2,1.,-1)
near=cv2.GaussianBlur(lm,(0,0),5.5);near/=near.max();far=cv2.GaussianBlur(lm,(0,0),20);far/=far.max();lit=np.clip(near*.8+far*.5,0,1.2)
A=[];B=[];K=[]   # segment starts, ends, (kind,depth,shade,rand)
def seg(a,b,kind,sh,r):A.append(a);B.append(b);K.append(np.stack([np.full(len(a),kind),(a[:,2]+b[:,2])/2,sh,r],1))
lv=0
for v in np.concatenate([np.linspace(.015,.2,11),np.linspace(.225,1.0,32)]):
    n=int(5+v*17)
    for j in range(n):
        az=(j+R.rand()*.8)/n*2*np.pi+lv*2.4;vv=v+R.randn()*.010;ln=half(vv)*R.uniform(.80,1.10)*(1.0 if vv>.05 else .9)
        drop=(-.10+.30*vv)*ln+.03;m=max(8,int(ln/.022));f=np.linspace(0,1,m);r=ln*f
        y=vv*HH-drop*.55+drop*f**1.25-(.05+.07*ln)*f**4;sw=R.randn()*.10*f*f
        o=np.array([np.sin(az),0,np.cos(az)]);sd=np.array([np.cos(az),0,-np.sin(az)]);P=o*r[:,None]+sd*(sw*ln)[:,None];P[:,1]=y
        seg(P[:-1],P[1:],1,(r[:-1]/half(vv)),R.rand(m-1))
        tw=[]
        for k in range(1,m):
            if f[k]<.10:continue
            for side in(-1,1):
                if R.rand()<.12:continue
                l=(ln*.36*(1-f[k])**.8+.045)*R.uniform(.7,1.2);an=np.deg2rad(R.uniform(38,58))*side;d=o*np.cos(an)+sd*np.sin(an);d=d+np.array([0,R.uniform(-.10,.24),0]);tw.append((P[k],d/np.linalg.norm(d),l))
        tw.append((P[-1],o+np.array([0,-.25,0]),.05))
        for p0,d,l in tw:
            c=max(4,int(l/.0068));g=np.linspace(0,1,c);Q=p0+d*(l*g)[:,None];Q[:,1]+=.12*l*g*g
            seg(Q[:-1:3],Q[np.minimum(np.arange(0,c-1,3)+3,c-1)],1,np.hypot(Q[:-1:3,0],Q[:-1:3,2])/half(vv),R.rand(len(Q[:-1:3])))
            for rep in range(3):
                ph=R.rand(c)*2*np.pi;e1=np.cross(d,[0,1,0]);e1/=np.linalg.norm(e1)+1e-9;e2=np.cross(d,e1);w=e1*np.cos(ph)[:,None]+e2*np.sin(ph)[:,None]*.75
                nd=d*.62+w*.80;nl=.036*R.uniform(.7,1.15,c)*(1-.35*g);b=Q+nd*nl[:,None];up=-w[:,1]
                seg(Q,b,0,np.hypot(b[:,0],b[:,2])/half(vv),np.clip(.5+.35*up+R.randn(c)*.14+.22*g,0,1))
    lv+=1
A=np.concatenate(A);B=np.concatenate(B);K=np.concatenate(K);print(len(A),'strokes')
tilt=.115
for M in(A,B):M[:,1]+=M[:,2]*tilt
o=np.argsort(K[:,1]);A,B,K=A[o],B[o],K[o]
xa,ya=px(A[:,0],A[:,1]);xb,yb=px(B[:,0],B[:,1])
ix=np.clip((xb/8).astype(int),0,lm.shape[1]-1);iy=np.clip((yb/8).astype(int),0,lm.shape[0]-1);lt=lit[iy,ix]
t=np.clip(K[:,2],0,1.15);wd=np.maximum(half(np.clip(A[:,1]/HH,0,1)),.08);dz=np.clip(K[:,1]/wd,-1,1);front=np.clip(.5+.62*dz,0,1);surf=np.clip(np.sqrt(A[:,0]**2+np.maximum(A[:,2],0)**2)/wd,0,1.1)
ao=(.10+.90*surf**2.1)*(.16+.84*front);r=K[:,3];side=np.clip(.62-.30*A[:,0]/wd,.3,1)
E=np.empty((len(A),3),'f')
need=K[:,0]==0;hue=R.rand(len(A))
base=np.stack([44+16*hue,78+26*r+10*hue,38+24*r],1)*(.42+.95*r)[:,None]        # BGR: deep fir with a cool cast
E[:]=base*(ao*side*1.02)[:,None]+np.array([26,96,150])*((lt**1.2)*(.18+.82*r)*(.15+.85*ao))[:,None]*.95+np.array([14,40,24])*(ao*lt)[:,None]
wood=np.array([26,40,58])*(ao*(.6+.6*r)*side)[:,None]+np.array([20,60,100])*(lt*ao*.6)[:,None];E[~need]=wood[~need]
E+=np.array([5,10,5]);E=np.clip(E,0,255)
im=np.zeros((Ht,Wd,3),np.uint8);al=np.zeros((Ht,Wd),np.uint8)
# the leader at the very top
for q in range(420):
    y0=R.uniform(-.045,.09)*HH;a_=R.choice([-1,1])*R.uniform(.3,1.0);n_=R.uniform(.02,.045);p1=px(0,y0);p2=px(a_*n_,y0-n_*.8);k=R.uniform(.5,1.2);cv2.line(im,tuple(map(int,p1)),tuple(map(int,p2)),(34*k,72*k,44*k),2,cv2.LINE_AA);cv2.line(al,tuple(map(int,p1)),tuple(map(int,p2)),255,2,cv2.LINE_AA)
# trunk
tx,ty=px(0,1.0*HH);bx,by=px(0,1.13*HH);w0=.062*s
tr=np.array([[tx-w0*.8,ty-.3*s],[tx+w0*.8,ty-.3*s],[bx+w0,by],[bx-w0,by]],np.int32);cv2.fillPoly(al,[tr],255)
for q in range(700):
    u=R.uniform(-1,1);y0=R.uniform(ty-.3*s,by);h=R.uniform(10,70);k=(.35+.65*(1-abs(u+.25)))*R.uniform(.5,1.15);cv2.line(im,(int(tx+u*w0),int(y0)),(int(tx+u*w0+R.randn()*3),int(min(by,y0+h))),(int(24*k),int(42*k),int(66*k)),3,cv2.LINE_AA)
S4=16;pa=np.stack([xa,ya],1);pb=np.stack([xb,yb],1);pa=np.round(pa*S4).astype(int);pb=np.round(pb*S4).astype(int);C=E.tolist();T=np.where(need,2,3).tolist();pa=pa.tolist();pb=pb.tolist()
for a,b,c,h in zip(pa,pb,C,T):cv2.line(im,a,b,c,h,cv2.LINE_AA,4);cv2.line(al,a,b,255,h,cv2.LINE_AA,4)
im=cv2.bitwise_and(im,im,mask=cv2.dilate(al,np.ones((3,3))))
f=im.astype('f');a=al.astype('f')/255
f=cv2.resize(f,(Wd//SS,Ht//SS),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(Wd//SS,Ht//SS),interpolation=cv2.INTER_AREA)
a=np.maximum(a,cv2.GaussianBlur((a>.6).astype('f'),(0,0),2)*(a>.02)*0)
rgb=np.clip(f/np.maximum(a,.35)[...,None],0,255)
cv2.imwrite('fir.png',np.dstack([rgb,a*255]).astype(np.uint8))
from PIL import Image
P=Image.fromarray(cv2.cvtColor(np.dstack([rgb,a*255]).astype(np.uint8),cv2.COLOR_BGRA2RGBA));P.save('fir.webp',quality=74,method=6,alpha_quality=70);import os;print(P.size,os.path.getsize('fir.webp')//1000,'KB')
bg=np.zeros((Ht//SS,Wd//SS,3),'f')+np.array([16,22,10]);bg=bg*(1-a[...,None])+rgb*a[...,None]
for q in L:
    x,y=[v/SS for v in px(*q)];g=np.zeros(bg.shape[:2],'f');cv2.circle(g,(int(x),int(y)),4,1.,-1,cv2.LINE_AA);x0,y0=max(0,int(x)-40),max(0,int(y)-40);z=g[y0:y0+80,x0:x0+80];z=cv2.GaussianBlur(z,(0,0),2)*1.4+cv2.GaussianBlur(z,(0,0),10)*4;bg[y0:y0+80,x0:x0+80]+=z[...,None]*np.array([130,200,255])
cv2.imwrite('look.jpg',np.clip(bg,0,255),[1,90])
