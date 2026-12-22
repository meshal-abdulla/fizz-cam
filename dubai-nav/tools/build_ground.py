import requests,re,rasterio,numpy as np
from rasterio.warp import reproject,Resampling,transform
from rasterio.transform import from_bounds
from concurrent.futures import ThreadPoolExecutor as T
from PIL import Image
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def ls(m): return re.findall(r'<Prefix>([^<]*L2A/)',requests.get(B+f'?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/40/R/CN/2026/{m}/').text)
def meta(p):
  n=p.split('/')[-2]; j=requests.get(B+p+n+'.json').json()['properties']; return (j['eo:cloud_cover'],j.get('s2:nodata_pixel_percentage',0),p)
with T(16) as t: P=sorted(t.map(meta,sum(t.map(ls,[2,3,4,10,11,12]),[])))
print(P[:6])
W,S,E,N=55.10,25.04,55.42,25.285
from concurrent.futures import ThreadPoolExecutor as T
import os,sys
w,H=3227,2716; c=[p for p in P if p[1]<1 and p[0]>0][:7]
def g(p):
  o=np.zeros((3,H,w),np.uint8)
  with rasterio.Env(GDAL_HTTP_PROXY=os.environ.get('HTTPS_PROXY','')):
    with rasterio.open(B+p[2]+'TCI.tif') as s:
      for i in range(3): reproject(rasterio.band(s,i+1),o[i],dst_transform=from_bounds(W,S,E,N,w,H),dst_crs='EPSG:4326',resampling=Resampling.cubic)
  return o
with T(7) as t: A=np.stack(list(t.map(g,c)))
m=np.percentile(A,40,axis=0).astype(np.uint8)
im=Image.fromarray(m.transpose(1,2,0)); im.save(sys.argv[1]+'/ground.jpg',quality=84)
