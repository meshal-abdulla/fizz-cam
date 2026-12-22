import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq, os, time, sys
px=os.environ.get('HTTPS_PROXY')
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=px)
W,S,E,N=55.10,25.04,55.42,25.285
for th,ty in [('transportation','segment'),('buildings','building_part'),('base','water'),('base','land_use'),('base','land'),('base','infrastructure'),('places','place'),('buildings','building')]:
    t=time.time()
    d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/',filesystem=s,format='parquet')
    f=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
    x=d.to_table(filter=f); pq.write_table(x,f'{ty}.parquet'); print(ty,len(x),os.path.getsize(f'{ty}.parquet'),round(time.time()-t),flush=True)
