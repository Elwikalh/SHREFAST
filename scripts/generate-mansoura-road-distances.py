#!/usr/bin/env python3
"""Rebuild an approximate matrix for the reviewed representative point snapshot.
Usage: python scripts/generate-mansoura-road-distances.py egypt.osm.pbf output.json YYYY-MM-DD
Requires osmium, numpy and scipy. Does not resolve names or verify point accuracy.
"""
import json, math, osmium, numpy as np, sys
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
if len(sys.argv)!=4: raise SystemExit(__doc__)
points=json.load(open('apps/web/lib/mansoura-road-distances.json'))['points']
allowed={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'}
class H(osmium.SimpleHandler):
 def __init__(self): super().__init__();self.nodes={};self.edges=[]
 def node(self,n):
  try: lat,lon=n.location.lat,n.location.lon
  except: return
  if 30.94<=lat<=31.15 and 31.25<=lon<=31.55:self.nodes[n.id]=(lat,lon)
 def way(self,w):
  h=w.tags.get('highway');access=w.tags.get('motor_vehicle') or w.tags.get('vehicle') or w.tags.get('access')
  if h not in allowed or access in ('no','private'):return
  oneway=w.tags.get('oneway','');roundabout=w.tags.get('junction')=='roundabout'
  refs=[n.ref for n in w.nodes]
  for a,b in zip(refs,refs[1:]):
   aa=self.nodes.get(a);bb=self.nodes.get(b)
   if not aa or not bb:continue
   dy=(aa[0]-bb[0])*111195;dx=(aa[1]-bb[1])*111195*math.cos(math.radians((aa[0]+bb[0])/2)); dist=math.hypot(dx,dy)
   if dist<=0:continue
   if oneway!='-1':self.edges.append((a,b,dist))
   if oneway not in ('yes','true','1') and not roundabout:self.edges.append((b,a,dist))
h=H();h.apply_file(sys.argv[1]);print('nodes/edges',len(h.nodes),len(h.edges),flush=True)
ids=list({id for a,b,_ in h.edges for id in (a,b)}); indexes={id:i for i,id in enumerate(ids)}
coords=np.array([h.nodes[id] for id in ids]);scaled=coords*np.array([1,math.cos(math.radians(31.04))]);tree=cKDTree(scaled)
valid={};chosen=[]
for name,p in points.items():
 d,idx=tree.query([p['lat'],p['lon']*math.cos(math.radians(31.04))]);
 if d*111195>200:continue
 valid[name]=p;chosen.append(idx)
# collapse duplicate edges using min, not addition
edges={}
for a,b,d in h.edges:
 k=(indexes[a],indexes[b]);edges[k]=min(edges.get(k,1e100),d)
a=np.fromiter((k[0] for k in edges),dtype=np.int32);b=np.fromiter((k[1] for k in edges),dtype=np.int32);v=np.fromiter(edges.values(),dtype=float)
graph=coo_matrix((v,(a,b)),shape=(len(ids),len(ids))).tocsr();dist=dijkstra(graph,directed=True,indices=chosen,return_predecessors=False)[:,chosen]
res={};names=list(valid)
for i,source in enumerate(names):
 for j,dest in enumerate(names):
  if i==j or not math.isfinite(dist[i,j]):continue
  res[source+'|'+dest]=round(float(dist[i,j])/1000,2)
open(sys.argv[2], 'w').write(json.dumps({'dataDate':sys.argv[3], 'points':valid,'km':res},ensure_ascii=False,separators=(',',':'))+'\n');print('valid points',len(valid),'routes',len(res),flush=True)
for n,p in valid.items():print(n,p['lat'],p['lon'])
print('port-said to toril',res.get('شارع بورسعيد|توريل'))
