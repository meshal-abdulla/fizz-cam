import pyarrow.parquet as pq, collections as C, json, math, heapq, os, hashlib, re, sys
import numpy as np, shapely, shapely.ops
from shapely import wkb, STRtree, affinity
from shapely.geometry import box, Point, LineString, Polygon
OUT=sys.argv[1]; os.makedirs(OUT+'/blocks',exist_ok=True)
W,S,E,N=55.10,25.04,55.42,25.285; L0,B0=(W+E)/2,(S+N)/2
KX=111320*math.cos(math.radians(B0))*1.0009; KY=110775
def prj(g): return shapely.transform(g,lambda a:np.column_stack([(a[:,0]-L0)*KX,-(a[:,1]-B0)*KY]))
BB=prj(box(W,S,E,N)); X0,Z0,X1,Z1=BB.bounds
def P(lon,lat): return ((lon-L0)*KX,-(lat-B0)*KY)
AR=re.compile('[\u0600-\u06ff]')
def name(n):
  if not n: return ''
  c=dict(n['common'] or []); r=c.get('en') or n['primary'] or ''
  r={'جسر القرهود':'Al Garhoud Bridge','طريق الشيخ راشد':'Sheikh Rashid Road'}.get(r,r)
  if AR.search(r):
    for q in n['rules'] or []:
      if not AR.search(q['value']): return q['value']
  return r
hsh=lambda s:int(hashlib.md5(s.encode()).hexdigest()[:8],16)
dump=lambda o:json.dumps(o,separators=(',',':'),ensure_ascii=False)
def ring(r):  # decimetres, delta coded, no closing point
  a=np.round(np.asarray(r.coords)[:-1]*10).astype(int); keep=[a[0]]
  for p in a[1:]:
    if (p!=keep[-1]).any(): keep.append(p)
  if len(keep)>1 and (keep[0]==keep[-1]).all(): keep.pop()
  if len(keep)<3: return None
  a=np.array(keep); d=np.vstack([a[0],np.diff(a,axis=0)]); return d.ravel().tolist()
def polys(g):
  if g.is_empty: return []
  return [p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon']

# ---------------- roads ----------------
seg=pq.read_table('segment.parquet').to_pylist()
CL={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'unclassified':5,'residential':6,'living_street':6,'service':7}
SP=[110,90,80,60,50,40,40,25]
nid={};nodes=[];nlev=[];edges=[];names={};dest={}
def nm(s): return names.setdefault(s,len(names))
nm('')
raw=[]; cnt=C.Counter()
for s in seg:
  if s['subtype']!='road' or s['class'] not in CL: continue
  fl={v for f in s['road_flags'] or [] for v in f['values']}
  if fl&{'is_abandoned','is_under_construction','is_indoor'}: continue
  if s['class']=='service' and s['subclass'] in('parking_aisle',): continue
  raw.append((s,fl))
  for c in s['connectors']: cnt[c['connector_id']]+=1
seg2edges=C.defaultdict(list)
mainc={c['connector_id'] for s,fl in raw if 'is_link' not in fl and CL[s['class']]<=4 for c in s['connectors']}
for s,fl in raw:
  g=prj(wkb.loads(s['geometry']))
  if not BB.intersects(g): continue
  L=g.length
  if L<0.5: continue
  one=0;priv=0
  for a in s['access_restrictions'] or []:
    w=a['when'] or {}
    if a['access_type']=='denied' and not w.get('vehicle') and not w.get('mode') and not w.get('using') and not w.get('recognized') and not w.get('during'):
      if w.get('heading')=='backward': one=1
      elif w.get('heading')=='forward': one=-1
      elif not w.get('heading') and not a['between']: priv=1
  k=CL[s['class']]; link='is_link' in fl
  sp=None
  for l in s['speed_limits'] or []:
    if l['max_speed']: sp=l['max_speed']['value']
  sp=sp or (SP[k] if not link else max(40,SP[k]-40))
  lv=[(0,1,0)]
  if s['level_rules']:
    lv=[(*(r['between'] or (0,1)),r['value']) for r in s['level_rules']]
  def level(t):
    for a,b,v in lv:
      if a<=t<=b and v: return v
    return 0
  cut={0.0:None,1.0:None}
  for c in s['connectors']:
    if cnt[c['connector_id']]>1 or c['at'] in(0,1): cut[c['at']]=c['connector_id']
  for a,b,v in lv:
    for t in(a,b): 
      if all(abs(t-q)*L>1 for q in cut): cut[t]=None
  if link:
    for t,c in list(cut.items()):
      if c in mainc:
        for q in(t-45/L,t+45/L):
          if 0<q<1 and all(abs(q-u)*L>12 for u in cut): cut[q]=None
  ts=sorted(cut)
  r=next((r['ref'] for r in s['routes'] or [] if r['ref']),'') if s['routes'] else ''
  n=name(s['names']); lab=n or r
  if r and n: lab=n+' ('+r+')'
  ds=''
  for d in s['destinations'] or []:
    ds=', '.join(dict.fromkeys(l['value'] for l in d['labels'] or [] if l['value'] and not AR.search(l['value'])))[:60]
    if ds: break
  for a,b in zip(ts,ts[1:]):
    p=shapely.ops.substring(g,a,b,normalized=True) if hasattr(shapely,'ops') else None
    if p is None or p.length<0.2: continue
    p=p.simplify(0.25); q=np.asarray(p.coords); m=(a+b)/2; lvl=level(m)
    ids=[]
    for t,pt in((a,q[0]),(b,q[-1])):
      key=cut[t] or f"{s['id']}@{t}"
      if key not in nid: nid[key]=len(nodes);nodes.append(pt);nlev.append(0)
      ids.append(nid[key])
    if one==-1: q=q[::-1];ids.reverse()
    seg2edges[s['id']].append(len(edges))
    edges.append(dict(a=ids[0],b=ids[1],k=k,link=link,n=nm(lab),one=1 if one else 0,sp=sp,lv=lvl,q=q,priv=priv,L=p.length,ds=nm(ds),tun='is_tunnel' in fl or lvl<0))
print('edges',len(edges),'nodes',len(nodes))
# lanes / width from class limited by real clearance to parallel carriageways
WD=[18.5,14.6,11,10.8,7.6,7,6.6,5]; W2=[22,18,15.5,14.6,8.4,7.4,7,5.4]
lines=[LineString(e['q']) for e in edges]; T=STRtree(lines)
for i,e in enumerate(edges):
  w=(4.6+(3.2 if e['k']<=1 else 0)) if e['link'] else (WD if e['one'] else W2)[e['k']]
  if e['k']<=4 and e['L']>8:
    best=99
    for t in(.25,.5,.75):
      p=lines[i].interpolate(t,normalized=True);q=lines[i].interpolate(min(1,t+3/e['L']),normalized=True)
      dx,dz=q.x-p.x,q.y-p.y;l=math.hypot(dx,dz) or 1;nx,nz=-dz/l*30,dx/l*30
      ray=LineString([(p.x-nx,p.y-nz),(p.x+nx,p.y+nz)])
      for j in T.query(ray,'intersects'):
        f=edges[j]
        if j==i or f['lv']!=e['lv'] or {f['a'],f['b']}&{e['a'],e['b']}: continue
        x=lines[j].intersection(ray)
        if x.is_empty: continue
        # parallel?
        u=np.asarray(lines[j].coords); v=u[-1]-u[0]; lv=np.hypot(*v) or 1
        if abs(v[0]*dx+v[1]*dz)/lv/l<.9: continue
        ow=(WD if f['one'] else W2)[f['k']] if not f['link'] else 5
        best=min(best,p.distance(x)*2*w/(w+ow))
    if best<99: w=max(3.6 if e['one'] else 6.4,min(w,best-.6))
  e['w']=w; e['ln']=max(1,round((w-1)/3.55)) if e['one'] else max(2,2*round((w-.6)/2/3.3))
# node heights: decks at level height, ramps relax at 5 %
adj=C.defaultdict(list)
for i,e in enumerate(edges): adj[e['a']].append((e['b'],e['L']));adj[e['b']].append((e['a'],e['L']))
inc=C.defaultdict(list)
for e in edges: inc[e['a']].append(e);inc[e['b']].append(e)
h=[0.]*len(nodes); garhoud={v for k,v in names.items() if 'Garhoud Bridge' in k}
for e in edges:
  if e['lv']>0:
    for n in(e['a'],e['b']): h[n]=max(h[n],11. if e['n']==names.get('Al Garhoud Bridge') or e['n'] in garhoud else 6.6*min(e['lv'],3))
floor=list(h)   # a bridge deck never sinks below this
def relax(gr):
 pqh=[(-v,i) for i,v in enumerate(h) if v>0]; heapq.heapify(pqh)
 while pqh:
   v,i=heapq.heappop(pqh); v=-v
   if v<h[i]-1e-6: continue
   for j,l in adj[i]:
     u=v-l*gr
     if u>h[j]+.05: h[j]=u;heapq.heappush(pqh,(-u,j))
relax(.055)
# ramps follow the height of the main road until they have separated from it
fixed={}
for e in edges:
  if not e['link'] or e['L']>60: continue
  for n,o,q in((e['a'],e['b'],e['q'][-1]),(e['b'],e['a'],e['q'][0])):
    if len(adj[o])!=2 or h[n]<.5: continue
    best=None
    for f in inc[n]:
      if f['link']: continue
      l=LineString(f['q']);d=l.project(Point(q));x=l.distance(Point(q))
      if x<(f['w']+e['w'])/2+3 and d>5 and d<l.length-1 or x<14 and d>5:
        v=h[f['a']]+(h[f['b']]-h[f['a']])*d/l.length
        if best is None or x<best[0]: best=(x,v)
    if best: fixed[o]=best[1]
for o,v in fixed.items(): h[o]=max(v,floor[o]*.9)
# smooth
for _ in range(3):
  for i in range(len(h)):
    if len(adj[i])==2 and h[i]>0 and i not in fixed:
      (a,la),(b,lb)=adj[i]; t=(h[a]*lb+h[b]*la)/(la+lb); h[i]=max(floor[i]*.9,.5*h[i]+.5*t)
# clearance: where one road passes over another there is room to drive under it
over=[]
for i,e in enumerate(edges):
  if e['lv']<=0: continue
  for j in T.query(lines[i],'crosses'):
    f=edges[j]
    if f['lv']>=e['lv'] or f['tun'] or {f['a'],f['b']}&{e['a'],e['b']}: continue
    x=lines[i].intersection(lines[j]); x=x if x.geom_type=='Point' else x.geoms[0]
    over.append((e['a'],e['b'],lines[i].project(x)/e['L'],f['a'],f['b'],lines[j].project(x)/f['L']))
print('overpasses',len(over))
def clear(m=5.6):
  k=0
  for a,b,t,c,d,u in over:
    g=m-(h[a]+(h[b]-h[a])*t-h[c]-(h[d]-h[c])*u)
    if g>.05: q=g/((1-t)**2+t*t); h[a]+=q*(1-t); h[b]+=q*t; k+=1
  return k
for _ in range(4):
  if not clear(): break
  relax(.075)
# carriageways that run into each other side by side must share one surface
par=[]
for n,i0 in enumerate(h):
  if i0<.3 or not inc[n]: continue
  pt=Point(nodes[n]); mine={id(e) for e in inc[n]}; e0=inc[n][0]; a=np.arctan2(*(e0['q'][-1]-e0['q'][0])[::-1])
  for j in T.query(pt.buffer(14)):
    f=edges[j]
    if id(f) in mine or f['L']<8: continue
    l=lines[j]
    if l.distance(pt)>f['w']/2+e0['w']/2: continue
    b=np.arctan2(*(f['q'][-1]-f['q'][0])[::-1])
    if abs(math.cos(a-b))>.86: par.append((n,f['a'],f['b'],l.project(pt)/l.length))
for _ in range(12):
  for n,a,b,t in par:
    v=h[a]+(h[b]-h[a])*t; d=v-h[n]
    if abs(d)<2.6: h[n]+=.5*d; h[a]-=.35*d*(1-t); h[b]-=.35*d*t
# two carriageways that leave (or reach) one point side by side stay level with each other until they are
# clear of one another; the one that climbs is split there
e2s={i:s for s,v in seg2edges.items() for i in v}; pos={id(e):i for i,e in enumerate(edges)}; nsplit=0
def away(e,n): return LineString(e['q'] if e['a']==n else e['q'][::-1])
for n in range(len(h)):
  if len(inc[n])<3: continue
  for i,e0 in enumerate(list(inc[n])):
    for f0 in list(inc[n])[i+1:]:
      e,f=e0,f0
      if n not in(e['a'],e['b']) or n not in(f['a'],f['b']) or e['a']==e['b'] or f['a']==f['b'] or min(e['L'],f['L'])<15: continue
      oh=lambda g:h[g['b'] if g['a']==n else g['a']]
      if max(h[n],oh(e),oh(f))<.5: continue
      le,lf=away(e,n),away(f,n); u=le.interpolate(15);v=lf.interpolate(15);o=le.interpolate(0)
      if (u.x-o.x)*(v.x-o.x)+(u.y-o.y)*(v.y-o.y)<.86*u.distance(o)*v.distance(o): continue
      # e = the one to split: the ramp, or the steeper of two ramps
      if (e['link'],abs(oh(e)-h[n])/e['L'])<(f['link'],abs(oh(f)-h[n])/f['L']): e,f,le,lf=f,e,lf,le
      need=(e['w']+f['w'])/2+.6; d=10
      while d<min(le.length,lf.length) and le.interpolate(d).distance(lf)<need: d+=4
      if d<14: continue
      c=le.interpolate(min(d,le.length)); t=min(1,lf.project(c)/lf.length); y=h[n]+(oh(f)-h[n])*t; far=oh(e)
      if d>le.length-12:
        m=e['b'] if e['a']==n else e['a']
        if len(inc[m])==2 and abs(h[m]-y)<2.5: h[m]=y
        continue
      if abs(h[n]+(far-h[n])*d/le.length-y)<.12: continue
      g=.09*(le.length-d); y=min(max(y,far-g),far+g)
      new=len(nodes); nodes.append((c.x,c.y)); h.append(y); nlev.append(0)
      p,q=np.asarray(shapely.ops.substring(le,0,d).coords),np.asarray(shapely.ops.substring(le,d,le.length).coords); s2=dict(e)
      if e['a']==n: m=e['b']; s2.update(a=new,q=q); e.update(b=new,q=p)
      else: m=e['a']; s2.update(b=new,q=q[::-1]); e.update(a=new,q=p[::-1])
      s2['L']=le.length-d; e['L']=d; inc[m]=[s2 if x is e else x for x in inc[m]]; inc[new]=[e,s2]
      seg2edges[e2s[pos[id(e)]]].append(len(edges)); e2s[len(edges)]=e2s[pos[id(e)]]; pos[id(s2)]=len(edges); edges.append(s2); nsplit+=1
# final grade limit over the finished graph
adj=C.defaultdict(list)
for e in edges: adj[e['a']].append((e['b'],e['L']));adj[e['b']].append((e['a'],e['L']))
relax(.08)
print('ramps split',nsplit,'still low',clear(5.))
lines=[LineString(e['q']) for e in edges]; T=STRtree(lines)
h=[0. if v<.5 else v for v in h]   # below this the road is drawn flat on the ground
sig={}
infra=pq.read_table('infrastructure.parquet').to_pylist()
NT=STRtree([Point(p) for p in nodes])
for x in infra:
  if x['class']=='traffic_signals':
    j=NT.nearest(prj(wkb.loads(x['geometry']).centroid)); 
    if Point(nodes[j]).distance(prj(wkb.loads(x['geometry']).centroid))<20: sig[int(j)]=1
bans=[]
for s,fl in raw:
  for t in s['prohibited_transitions'] or []:
    if len(t['sequence'])==1 and not (t['when'] and (t['when']['during'] or t['when']['mode'] or t['when']['using'])):
      c=nid.get(t['sequence'][0]['connector_id']); 
      if c is None: continue
      A=[i for i in seg2edges[s['id']] if c in(edges[i]['a'],edges[i]['b'])];B=[i for i in seg2edges.get(t['sequence'][0]['segment_id'],[]) if c in(edges[i]['a'],edges[i]['b'])]
      if len(A)==1 and len(B)==1: bans.append([A[0],B[0]])
with open(OUT+'/roads.json','w') as f:
  f.write('{"names":'+dump(list(names))+',\n"nodes":'+dump([v for p,q in zip(nodes,h) for v in(round(p[0]*10),round(p[1]*10),round(q*10))])+',\n"signals":'+dump(sorted(sig))+',\n"bans":'+dump(bans)+',\n"edges":[\n')
  rows=[]
  for e in edges:
    a=np.round(e['q']*10).astype(int); mid=[]; p=a[0]
    for q in a[1:-1]: mid+= (q-p).tolist(); p=q
    rows.append(dump([e['a'],e['b'],e['k']+(10 if e['link'] else 0),e['n'],round(e['w']*10),e['ln'],e['one'],e['sp'],e['priv']|(2 if e['tun'] else 0),e['ds'],mid]))
  f.write(',\n'.join(rows)+'\n]}')
# rail
rail=[]
for s in seg:
  if s['subtype']!='rail' or s['class'] not in('subway','monorail','tram'): continue
  g=prj(wkb.loads(s['geometry'])); L=g.length
  lr=[(*(r['between'] or (0,1)),r['value']) for r in s['level_rules'] or []]
  ts=sorted({0,1,*[t for a,b,_ in lr for t in(a,b)]})
  for a,b in zip(ts,ts[1:]):
    v=next((v for p,q,v in lr if p<=(a+b)/2<=q),0)
    if v<0: continue
    p=shapely.ops.substring(g,a,b,normalized=True).intersection(BB)
    for q in(p.geoms if hasattr(p,'geoms') else [p]):
      if q.geom_type=='LineString' and q.length>60: rail.append(dict(k=s['class'],l=v,p=np.round(np.asarray(q.simplify(.3).coords)*10).astype(int).ravel().tolist()))
stations=[]
subs=[LineString(np.array(r['p']).reshape(-1,2)/10) for r in rail if r['k']=='subway']
for x in infra:
  if x['class']=='subway_station':
    c=prj(wkb.loads(x['geometry']).centroid)
    near=[l for l in subs if l.distance(c)<60]
    if not near or any(math.hypot(c.x-q['x'],c.y-q['z'])<150 for q in stations): continue
    # centre between the tracks
    t=[l.interpolate(l.project(c)) for l in near]; mx=sum(p.x for p in t)/len(t);mz=sum(p.y for p in t)/len(t)
    l=near[0];d=l.project(c);p,q=l.interpolate(max(0,d-20)),l.interpolate(min(l.length,d+20))
    stations.append(dict(n=name(x['names']),x=round(mx,1),z=round(mz,1),a=round(math.atan2(q.y-p.y,q.x-p.x),4)))
# crossings
cross=[]; seen=set()
main=[i for i,e in enumerate(edges) if 2<=e['k']<=6 and not e['tun']]; MT=STRtree([lines[i] for i in main])
for x in infra:
  if x['class']!='crossing': continue
  c=prj(wkb.loads(x['geometry']).centroid);
  j=MT.nearest(c);i=main[j]; l=lines[i]
  if l.distance(c)>1.5 or l.length<6: continue
  if h[edges[i]['a']]>.3 or h[edges[i]['b']]>.3: continue
  key=(round(c.x/6),round(c.y/6))
  if key in seen: continue
  seen.add(key)
  d=l.project(c);p,q=l.interpolate(max(0,d-2)),l.interpolate(min(l.length,d+2))
  cross.append([round(c.x*10),round(c.y*10),round(math.atan2(q.y-p.y,q.x-p.x)*100),round(edges[i]['w']*10)])
# ---------------- land ----------------
KIND={}
def fair(x):
  c=x['class']
  return {'apron':'apron','runway':'runway','taxiway':'taxiway','stopway':'taxiway','helipad':'apron'}.get(c) if x['subtype']=='airport' else None
def cls(rows,fn):
  o=C.defaultdict(list)
  for x in rows:
    k=fn(x)
    if not k: continue
    g=prj(wkb.loads(x['geometry']))
    if g.geom_type=='LineString' and k in('runway','taxiway'): g=g.buffer(30 if k=='runway' else 11.5,cap_style='flat',join_style='round')
    if g.geom_type not in('Polygon','MultiPolygon'): continue
    o[k].append(shapely.make_valid(g).intersection(BB))
  return o
wr=pq.read_table('water.parquet').to_pylist()
lu=pq.read_table('land_use.parquet').to_pylist(); la=pq.read_table('land.parquet').to_pylist()
def fw(x):
  if x['class']=='swimming_pool':return 'pool'
  if x['class']=='reflecting_pool': return 'pool'
  return 'water'
def fl_(x):
  c=x['class']
  if c in('grass','garden','park','meadow','flowerbed','rough','village_green','recreation_ground'):return 'grass'
  if c in('fairway','green','tee'):return 'fairway'
  if c=='bunker': return 'sand'
  if c in('pitch',):return 'pitch'
  if c in('track',):return 'track'
  if c in('pedestrian',):return 'paving'
def fa(x):
  if x['class'] in('beach','sand'):return 'sand'
  if x['class'] in('wood','forest','scrub','grassland','wetland'):return 'scrub'
land=C.defaultdict(list)
for o in(cls(wr,fw),cls(lu,fl_),cls(la,fa),cls(infra,fair),cls([x for x in infra if x['class']=='parking'],lambda x:'parking')):
  for k,v in o.items(): land[k]+=v
runways=[];gates=[]
con=[(n,prj(wkb.loads(x['geometry']))) for x in pq.read_table('building.parquet').to_pylist() for n in[name(x['names'])] if n.startswith('Concourse')]
for x in infra:
  g=prj(wkb.loads(x['geometry']))
  if x['class']=='runway' and g.geom_type=='LineString' and g.length>1500: runways.append(np.round([*g.coords[0],*g.coords[-1]],1).tolist())
  if x['class']=='airport_gate' and con:
    b=min((c[1] for c in con),key=lambda c:c.distance(g)); q=b.exterior.interpolate(b.exterior.project(g)) if b.geom_type=='Polygon' else None
    if q is None or b.distance(g)>90: continue
    l=b.exterior;d=l.project(q);u,v=l.interpolate(max(0,d-4)),l.interpolate(min(l.length,d+4)); a=math.atan2(v.y-u.y,v.x-u.x)-math.pi/2
    if shapely.contains_xy(b,q.x+4*math.cos(a),q.y+4*math.sin(a)): a+=math.pi
    p=(q.x+47*math.cos(a),q.y+47*math.sin(a))
    if all(math.hypot(p[0]-k[0],p[1]-k[1])>74 for k in gates): gates.append([round(p[0],1),round(p[1],1),round(a+math.pi,3)])
with open(OUT+'/land.json','w') as f:
  rows=[]
  for k in('sand','scrub','grass','fairway','paving','parking','apron','taxiway','runway','track','pitch','water','pool'):
    for g in polys(shapely.unary_union(land[k])):
      g=g.simplify(.8 if k!='pool' else .3)
      if g.area<(12 if k=='pool' else 40): continue
      r=[ring(g.exterior)]+[ring(i) for i in g.interiors if Polygon(i).area>30]
      r=[q for q in r if q]
      if r: rows.append(dump([k,r]))
  f.write('{"polys":[\n'+',\n'.join(rows)+'],\n"rail":'+dump(rail)+',\n"stations":'+dump(stations)+',\n"cross":'+dump(cross)+',\n"runways":'+dump(runways)+',\n"gates":'+dump(gates)+'}')
print('land',len(rows),'rail',len(rail),'st',len(stations),'cross',len(cross))
waterU=shapely.unary_union(land['water']); shapely.prepare(waterU)
# ---------------- trees ----------------
trees=[]
for x in la:
  if x['class']=='tree':
    p=prj(wkb.loads(x['geometry']).centroid); trees.append((p.x,p.y))
  if x['class']=='tree_row':
    g=prj(wkb.loads(x['geometry']))
    for d in np.arange(0,g.length,8): p=g.interpolate(d);trees.append((p.x,p.y))
# ---------------- buildings ----------------
B=pq.read_table('building.parquet').to_pylist(); PT=C.defaultdict(list)
for p in pq.read_table('building_part.parquet').to_pylist(): PT[p['building_id']].append(p)
geo=[prj(wkb.loads(x['geometry'])) for x in B]
cen=np.array([[g.centroid.x,g.centroid.y] for g in geo]); area=np.array([g.area for g in geo])
def hk(x):
  if x['height'] and x['height']>2: return x['height']
  if x['num_floors'] and x['num_floors']>0: return x['num_floors']*(3.5 if x['num_floors']<40 else 3.8)+2
known=[(i,hk(x)) for i,x in enumerate(B) if hk(x)]
ki=np.array([i for i,_ in known]);kh=np.array([v for _,v in known]);KT=STRtree(shapely.points(cen[ki]))
ind=shapely.unary_union([prj(wkb.loads(x['geometry'])).buffer(0) for x in lu if x['class'] in('industrial',)]);shapely.prepare(ind)
def guess(i):
  r=hsh(B[i]['id'])/2**32; a=area[i]; x=B[i]; c=x['class'] or ''
  if c in('roof','carport','garage','shed','hut','kiosk','guardhouse','service'): return 3.6+r
  if c in('mosque',):return 12
  if a<60: return 3.4+r
  if a<650: base=7.5+r*2.2
  elif shapely.contains_xy(ind,*cen[i]) or c in('warehouse','industrial'): return 8.5+r*4
  else: base=11+r*4
  j=KT.query(Point(cen[i]).buffer(130)); 
  if len(j)>=2 and a>380:
    m=np.median(kh[j]); 
    if m>14 and a<5000: return max(base,m*(.6+.5*r))
  return base
CUSTOM={'burj khalifa':0,'burj al arab':0,'museum of the future':0,'dubai frame':0,'cayan tower':0,'ain dubai':0}
cust={}; est=0
tiles=C.defaultdict(list); sky=[]; TS=1500; roofs=[]
APT={'5636c773':22,'d4cda266':10,'5005d481':7,'b68c482c':7.5,'a212b824':8,'a9edf150':36,'88931fd4':36}   # Concourse D, Terminal 1, Terminal 3 and its roof, west pier, Emirates' two car parks (13 levels)
LANDSIDE=shapely.Polygon([(8900,-9760),(9973,-8985),(10300,-9000),(10250,-9450),(9900,-9700),(9680,-9380),(9078,-9800)])
def bclass(x,H,a,i):
  c=x['class'] or '';s=x['subtype'] or ''; r=hsh(x['id'])%100
  if c in('roof','carport'): return 5
  if c in('warehouse','industrial','hangar') or (H<16 and a>900 and shapely.contains_xy(ind,*cen[i])): return 4
  if H<15 and a<900: return 0
  if s=='commercial' or c in('office','commercial'): return 2 if r<65 else 3
  if c in('hotel','apartments','residential','dormitory') or s=='residential': return 1 if r<72 else 2
  if H>120: return [2,1,3,2,1][r%5]
  if H>32: return [1,1,2,1,3][r%5]
  return 1 if r<65 else 3
cur=-1; under=C.defaultdict(list)   # building -> streets that run beneath it
_e,_b=STRtree(geo).query([l if not e['tun'] and e['lv']<=0 else None for l,e in zip(lines,edges)],'intersects')
for i,j in zip(_b.tolist(),_e.tolist()):
  e=edges[j]
  if not e['tun'] and e['lv']<=0 and max(h[e['a']],h[e['b']])<4 and lines[j].intersection(geo[i]).length>3: under[i].append(j)
print('buildings over a street',len(under))
# covered car park of the Pharaohs' Club, open to the drive under the Pyramids building (frame shared with js/parking.js)
_a=math.atan2(-58.1,-50.1); GYM=shapely.unary_union([Polygon([(6003.3+math.cos(_a)*u-math.sin(_a)*v,-7461.8+math.sin(_a)*u+math.cos(_a)*v) for u,v in q]) for q in (((7,3),(72,3),(72,16.9),(7,16.9)),((10.4,-3),(18.4,-3),(18.4,-4.3),(66,-4.3),(66,-30.2),(10.4,-30.2)))])
# its front to the courtyard, right of the archway, is open too, two storeys high
FRONT=Polygon([(6003.3+math.cos(_a)*u-math.sin(_a)*v,-7461.8+math.sin(_a)*u+math.cos(_a)*v) for u,v in ((-6,5.8),(7.05,5.8),(7.05,18.9),(-6,18.9))])
def emit(g,h0,h1,st,seed,tall,col=0):
  if h0==0 and cur in under:
    lane=shapely.unary_union([lines[j].buffer(edges[j]['w']/2+1.3,cap_style='square') for j in under[cur]])
    porch=g.intersection(FRONT)
    if porch.area>50: emit1(porch,10.2,h1,st,seed,tall,col); g=g.difference(FRONT)
    if h1>7.5: emit1(g,6.2,h1,st,seed,tall,col); h1=6.2
    g=g.difference(lane)
    bay=g.intersection(GYM)
    if bay.area>50: emit1(bay,5,h1,st,seed,tall,col); g=g.difference(GYM)
  emit1(g,h0,h1,st,seed,tall,col)
def emit1(g,h0,h1,st,seed,tall,col=0):
  for p in polys(g):
    p=p.simplify(.35 if p.area<2000 else .6)
    if p.area<8 or p.is_empty: continue
    p=shapely.geometry.polygon.orient(p); rs=[ring(p.exterior)]+[ring(q) for q in p.interiors if Polygon(q).area>12]
    if not rs[0]: continue
    rec=[round(h0*10),round(h1*10),st,seed,[q for q in rs if q]]
    if col: rec.append(col)
    c=p.centroid
    if tall: sky.append(rec)
    else: tiles[(int((c.x-X0)//TS),int((c.y-Z0)//TS))].append(rec)
def color(x):
  c=x.get('facade_color')
  return int(c[1:],16) if c and re.match('^#[0-9a-fA-F]{6}$',c) else 0
labels=[]
WAFI={'d1d8462c-4b08-48e8-98ff-583b15235431':14,'1f0e2c3a-b09a-4667-b304-0a9df8edce70':12,'4e8809f8-9594-4a80-a25a-e891d3e12394':0,'85a327ae-8173-4756-8161-30fe68dd8250':0,'e8990747-c03a-43dd-9fa6-c936436a8546':0,'bfc1a2db-57db-4b76-b0fa-95125dd9115b':0,'e6e1d150-d42c-4565-ae74-a2911cacd281':14}
_lt=STRtree(lines)
def small_near(i): return _lt.query(geo[i].buffer(9)).tolist()
for i,x in enumerate(B):
  if x['is_underground'] or not(X0<cen[i][0]<X1 and Z0<cen[i][1]<Z1): continue
  n=name(x['names']); ln=n.lower()
  if 'Jumeirah Burj Al Arab' in n or 'برج العرب' in str(x['names'] and x['names']['primary']): ln='burj al arab'
  if ln in CUSTOM: 
    g=geo[i]; r=g.minimum_rotated_rectangle; c=np.asarray(r.exterior.coords); e=[c[1]-c[0],c[2]-c[1]]; e.sort(key=lambda v:-np.hypot(*v))
    V=np.asarray(g.exterior.coords)-cen[i]; far=V[np.argmax(np.hypot(V[:,0],V[:,1]))]
    cust[ln]=dict(f=round(math.atan2(far[1],far[0]),4),ring=np.round(V,1).ravel().tolist(),x=round(float(cen[i][0]),1),z=round(float(cen[i][1]),1),a=round(math.atan2(e[0][1],e[0][0]),4),l=round(float(np.hypot(*e[0])),1),w=round(float(np.hypot(*e[1])),1)); continue
  cur=i
  # Wafi is modelled by hand in js/wafi.js: keep the mall and podium as plain stone blocks, drop what the model replaces
  if x['id'][:8] in('27da931c','e0edca72','33aee12d') and n.startswith('Concourse'): continue   # modelled in js/airport.js
  if x['id'][:8] in('91a0500e','90092043'): continue   # hotel and airline headquarters, modelled in js/garhoud.js
  if x['class']=='train_station' and any(math.hypot(q['x']-cen[i][0],q['z']-cen[i][1])<45 for q in stations): continue   # the golden station shell stands here
  if x['id'] in WAFI:
    if WAFI[x['id']]==14 and area[i]>9999: geo[i]=geo[i].difference(shapely.box(6131,-7256,6175,-7203)); cust['wafi']=[np.round([v for p in r.coords for v in p],1).tolist() for r in [geo[i].exterior,*geo[i].interiors]]   # the Raffles porch is modelled
    if WAFI[x['id']]: emit(geo[i],0,WAFI[x['id']],5,1,False,0xd8c6a6)
    continue
  H=hk(x)
  # airport landside: photographs show it low and open in front of the concourses, so unrecorded heights stay modest
  if x['id'][:8] in APT: H=APT[x['id'][:8]]
  elif not H and LANDSIDE.contains(Point(cen[i])):
    if x['class'] in('carport','roof'):
      emit(geo[i],3.0,3.35,5,1,False,0xdedcd6); r=geo[i].minimum_rotated_rectangle.buffer(-.5)
      if r.geom_type=='Polygon' and not r.is_empty:
        l=r.exterior
        for d in np.arange(0,l.length,max(8,l.length/12)): q=l.interpolate(d); emit(q.buffer(.16,cap_style='square'),0,3.0,5,1,False,0x8f9498)
      continue
    H=min(guess(i),5.5);est+=1
  if not H: H=guess(i);est+=1
  if shapely.box(5925,-7480,6080,-7340).contains(geo[i]): continue   # Khan Murjan's pavilions, modelled in js/wafi.js
  if area[i]<120 and not hk(x) and (any(edges[j]['k']<=5 for j in under[i]) or any(edges[j]['k']<=5 and edges[j]['lv']<=0 and not edges[j]['tun'] and lines[j].distance(geo[i])<edges[j].get('w',7)/2-.4 for j in small_near(i))): continue   # gate cabins and gantries drawn across a main carriageway
  if n=='Emirates Towers': pass
  seed=hsh(x['id'])%1000; st=bclass(x,H,area[i],i); tall=H>=55
  ps=[p for p in PT[x['id']] if not p['is_underground']] if x['has_parts'] else []
  if any(hk(p) for p in ps):
    mx=0
    for p in ps:
      ph=hk(p) or min(H,18); m=p['min_height'] or ((p['min_floor'] or 0)*3.6); 
      if ph<=m: continue
      if (name(p['names'])or n)=='Dubai Mall Zaabeel Parking Garage' : ph=min(ph,30)
      emit(prj(wkb.loads(p['geometry'])),m,ph,st,seed,tall or ph>=55,color(p) or color(x)); mx=max(mx,ph)
    H=max(mx,H if hk(x) else 0)
    if len(ps)<3 and area[i]>1.6*sum(prj(wkb.loads(p['geometry'])).area for p in ps): emit(geo[i],0,min(14,H),st,seed,tall,color(x))
  else:
    g=geo[i]; f=g.area/ (g.minimum_rotated_rectangle.area or 1)
    # very wide "tower" outlines are podium + tower: set the shaft back
    if not hk(x) or area[i]<4200 or H<45: emit(g,0,H,st,seed,tall,color(x))
    else:
      emit(g,0,16,st,seed,tall,color(x)); k=math.sqrt(1700/area[i]); emit(affinity.scale(g,k,k,origin=g.representative_point()),16,H,st,seed,tall,color(x))
  if n and H>150: labels.append([n,round(cen[i][0]),round(cen[i][1]),round(H)])
idx=[]; blocks=C.defaultdict(list)
for (a,b),v in sorted(tiles.items()):
  if not v: continue
  t=[(p) for p in trees if a==int((p[0]-X0)//TS) and b==int((p[1]-Z0)//TS)]
  blocks[a//4,b//4].append(f'"{a}_{b}":'+'{"b":[\n'+',\n'.join(map(dump,v))+'],"t":'+dump([round(q*10) for p in t for q in p])+'}'); idx.append([a,b,len(v)])
for (a,b),l in blocks.items(): open(f'{OUT}/blocks/{a}_{b}.json','w').write('{'+',\n'.join(l)+'}')
open(OUT+'/skyline.json','w').write('[\n'+',\n'.join(map(dump,sky))+'\n]')
# ---------------- places ----------------
pl=[];seen=set()
rows=pq.read_table('place.parquet').to_pylist()
rows.sort(key=lambda x:-(x['confidence'] or 0))
print(rows[0].keys())
for x in rows:
  n=name(x['names'])
  if not n or AR.search(n) or (x['confidence'] or 0)<.93 or len(n)>48: continue
  p=prj(wkb.loads(x['geometry'])); k=n.lower()
  if k in seen or not(X0<p.x<X1 and Z0<p.y<Z1): continue
  c=(x.get('categories') or {}).get('primary') or (x.get('basic_category') or '')
  if re.search('real_estate|consult|marketing|agency|contractor|software|lawyer|legal|advert|supplier|cleaning|insurance|wholesale|equipment|engineering|printing|employment|accountant|manufact|cargo|freight|service',c): continue
  if 'terminal' in k and 'airport' in k and math.hypot(p.x-P(55.36,25.25)[0],p.y-P(55.36,25.25)[1])>3500: continue
  seen.add(k); pl.append([n,c.replace('_',' '),round(p.x),round(p.y)])
  if len(pl)>=14000: break
open(OUT+'/places.json','w').write('[\n'+',\n'.join(map(dump,pl))+'\n]')
labels.sort(key=lambda l:-l[3])
open(OUT+'/city.json','w').write(json.dumps(dict(origin=[L0,B0],k=[KX,KY],bounds=[X0,Z0,X1,Z1],tile=TS,tiles=idx,custom=cust,labels=labels[:90]),ensure_ascii=False))
print('places',len(pl),'sky',len(sky),'tiles',len(idx),'buildings',sum(i[2] for i in idx),'estimated h',est,cust)
