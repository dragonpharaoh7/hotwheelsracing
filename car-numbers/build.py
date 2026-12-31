"""Builds the two car-number fonts (white shapes and full color) from designs.py and puts them into ../index.html.

    pip install fonttools brotli shapely
    python3 car-numbers/build.py

To change one car, edit its line in designs.py and run this again. A number with no
design keeps the site's own lettering.
"""
import re,sys,math,os,base64,json,tempfile
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely import affinity
from shapely.geometry.polygon import orient
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.colorLib.builder import buildCOLR,buildCPAL
from designs import D,BAR
CAP=720; SIDE=14
def rnd(pts):
    # polygon with rounded corners, x,y[,radius]
    out=[];n=len(pts)
    for i,p in enumerate(pts):
        x,y=p[:2];r=p[2] if len(p)>2 else 0
        if not r: out.append((x,y));continue
        a=pts[i-1];b=pts[(i+1)%n]
        u=(a[0]-x,a[1]-y);v=(b[0]-x,b[1]-y);lu=math.hypot(*u);lv=math.hypot(*v)
        ang=math.acos(max(-1,min(1,(u[0]*v[0]+u[1]*v[1])/lu/lv)))
        t=min(r/math.tan(ang/2) if ang>1.2 else r,lu*(.5 if len(a)>2 and a[2] else .95),lv*(.5 if len(b)>2 and b[2] else .95))
        p0=(x+u[0]/lu*t,y+u[1]/lu*t);p1=(x+v[0]/lv*t,y+v[1]/lv*t);c=.5523
        c0=(p0[0]+(x-p0[0])*c,p0[1]+(y-p0[1])*c);c1=(p1[0]+(x-p1[0])*c,p1[1]+(y-p1[1])*c)
        for s in range(13):
            s/=12;q=1-s
            out.append(tuple(q**3*p0[j]+3*q*q*s*c0[j]+3*q*s*s*c1[j]+s**3*p1[j] for j in(0,1)))
    return out
def contour(t):
    hole=t[0]=='H';t=t.lstrip('H');kind=t[0] if t[0] in 'BE' else '';t=t.lstrip('BE')
    if kind:
        v=[float(z) for z in t.split(',')];x0,y0,x1,y1=v[:4]
        if kind=='E':
            P=[((x0+x1)/2+(x1-x0)/2*math.cos(a*math.pi/32),(y0+y1)/2+(y1-y0)/2*math.sin(a*math.pi/32)) for a in range(64)]
        else: P=rnd([(x0,y0,v[4]),(x1,y0,v[4]),(x1,y1,v[4]),(x0,y1,v[4])])
    else: P=rnd([tuple(float(z) for z in q.split(',')) for q in t.split('|')])
    return hole,Polygon(P).buffer(0)
def face(d):
    grp=[]
    def comb(g):
        s=unary_union([p for h,p in g if not h]);h=[p for h,p in g if h]
        return s.difference(unary_union(h)) if h else s
    for t in d['shape']:
        if t[0]=='+':
            dx,dy=map(float,t[1:].split(','));grp+= [(h,affinity.translate(p,dx,dy)) for h,p in grp]
        else: grp.append(contour(t))
    s=comb(grp);k=1/d['k'];sl=d['sl']
    # upright grid (y down) -> slanted, y up, 0..1000
    return affinity.affine_transform(s,[k*d['xs'],-sl*k,0,-k,sl*(1000+d['oy']*k),1000+d['oy']*k])
def sweep(p,dx,dy):
    parts=[p,affinity.translate(p,dx,dy)]
    for g in getattr(p,'geoms',[p]):
        for r in [g.exterior,*g.interiors]:
            c=list(r.coords)
            for a,b in zip(c,c[1:]):
                q=Polygon([a,b,(b[0]+dx,b[1]+dy),(a[0]+dx,a[1]+dy)])
                if q.area>1: parts.append(q.buffer(.3))
    return unary_union(parts)
def layers(d):
    f=face(d);y0,y1=f.bounds[1],f.bounds[3];s=CAP*d['size']/(y1-y0);f=affinity.translate(affinity.scale(affinity.translate(f,0,-y0),s,s,origin=(0,0)),0,CAP*(1-d['size'])/2);out=[]
    for l in d['layers']:
        c,w=l[:2];p=f.buffer(w*s,join_style=2,mitre_limit=1.6) if w else f
        if len(l)>2: p=sweep(p,l[2]*s,-l[3]*s)
        out.append((c,p.simplify(.8)))
    x0=min(p.bounds[0] for _,p in out);x1=max(p.bounds[2] for _,p in out)
    return [(c,affinity.translate(p,SIDE-x0,0)) for c,p in out],round(x1-x0+2*SIDE)
def glyph(p):
    pen=TTGlyphPen(None)
    for g in getattr(p,'geoms',[p]):
        if g.area<20: continue
        g=orient(g,-1)
        for r in [g.exterior,*g.interiors]:
            c=[(round(x),round(y)) for x,y in r.coords[:-1]];pen.moveTo(c[0]);[pen.lineTo(q) for q in c[1:]];pen.closePath()
    return pen.glyph()
WIDE={1:.56,2:.92,3:1.28,4:1.35}   # usual width by digit count, in ems
# Extra room on the left in lists, for numbers whose weight sits so far left that they look off center.
NUDGE={'0 1/2':90}
def plain(d,digits):
    """The bare shape for lists: one height, and wide or narrow numbers pulled toward the usual width."""
    f=face(d);y0,y1=f.bounds[1],f.bounds[3];s=CAP/(y1-y0);f=affinity.scale(affinity.translate(f,0,-y0),s,s,origin=(0,0))
    x0,x1=f.bounds[0],f.bounds[2];k=(WIDE[digits]*1000/(x1-x0))**.6
    f=affinity.scale(affinity.translate(f,-x0,0),k,1,origin=(0,0)).simplify(.8)
    return affinity.translate(f,45,0),round((x1-x0)*k+90)
def main(out,color):
    G={'.notdef':TTGlyphPen(None).glyph()};A={'.notdef':(400,0)};cmap={};order=['.notdef']
    names={**{str(i):f'd{i}' for i in range(10)},' ':'space','/':'slash','½':'onehalf'}
    for ch,n in names.items(): order.append(n);G[n]=TTGlyphPen(None).glyph();A[n]=(0,0);cmap[ord(ch)]=n
    pal=[];colr={};subs=[]
    for num,d in D.items():
        n='n'+re.sub(r'\W','_',num);k=0 if color else NUDGE.get(num,0)
        if color:
            L,w=layers(d);rec=[]
            for i,(c,p) in enumerate(L):
                g=f'{n}.{i}';order.append(g);G[g]=glyph(p);A[g]=(w,0)
                if c not in pal: pal.append(c)
                rec.append((g,pal.index(c)))
            shape=L[0][1];colr[n]=rec
        else: shape,w=plain(d,2 if '/' in num else len(num));shape=affinity.translate(shape,k,0);w+=k
        order.append(n);G[n]=glyph(shape);A[n]=(w,0)
        # The page writes "0½": iPhones can add the width of a typed space after the drawing, which pushes it off center.
        for t in {num,num.replace(' 1/2','½')}: subs.append((len(t),f"sub {' '.join(names[c] for c in t)} by {n};"))
    fb=FontBuilder(1000,isTTF=True);fb.setupGlyphOrder(order);fb.setupCharacterMap(cmap);fb.setupGlyf(G)
    gl=fb.font['glyf'];A={g:(w,getattr(gl[g],'xMin',0) or 0) for g,(w,_) in A.items()}
    fb.setupHorizontalMetrics(A);fb.setupHorizontalHeader(ascent=860,descent=-140)
    fb.setupNameTable({'familyName':'HWRS Car Numbers'+(' Color' if color else ''),'styleName':'Regular'})
    fb.setupOS2(version=4,sTypoAscender=860,sTypoDescender=-140,sTypoLineGap=0,usWinAscent=860,usWinDescent=200,fsSelection=0x40|0x80);fb.setupPost()
    f=fb.font
    # Whole numbers become one drawing each; longest first, so 300 wins over 3.
    one=[s for l,s in subs if l==1];many=[s for l,s in sorted(subs,key=lambda z:-z[0]) if l>1]
    addOpenTypeFeaturesFromString(f,'languagesystem DFLT dflt;languagesystem latn dflt;\nfeature ccmp {\n lookup A {'+'\n'.join(many)+'} A;\n lookup B {'+'\n'.join(one)+'} B;\n} ccmp;')
    if color: f['COLR']=buildCOLR(colr,version=0);f['CPAL']=buildCPAL([[tuple(int(c[i:i+2],16)/255 for i in(1,3,5))+(1,) for c in pal]])
    f.flavor='woff2';f.save(out)
    print(len(D),'numbers',os.path.getsize(out),'bytes')
def embed():
    page=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','index.html');h=open(page,encoding='utf-8').read()
    css=''
    with tempfile.TemporaryDirectory() as t:
        for color,name in ((0,'Car Numbers'),(1,'Car Numbers Color')):
            f=os.path.join(t,'n.woff2');main(f,color);b=base64.b64encode(open(f,'rb').read()).decode()
            css+=f"@font-face{{font-family:'{name}';src:url(data:font/woff2;base64,{b}) format('woff2')}}\n"
    h,a=re.subn(r'(/\*CN-FONT\*/).*?(/\*END\*/)',lambda m:m[1]+css+m[2],h,flags=re.S)
    h,c=re.subn(r'(/\*CN-SET\*/).*?(/\*END\*/)',lambda m:m[1]+json.dumps(BAR)+m[2],h,flags=re.S)
    assert a==1 and c==1,'markers missing from index.html'
    open(page,'w',encoding='utf-8').write(h)
if __name__=='__main__': embed()
