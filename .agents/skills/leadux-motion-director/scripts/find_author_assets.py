#!/usr/bin/env python3
"""Read-only name/path media candidate discovery. Does not verify human identity."""
import os, json, argparse, pathlib
MEDIA={'.png','.jpg','.jpeg','.webp','.gif','.webm','.mov','.mp4'}
TOKENS=['sticker','стикер','author','slava','bushmakin','vyacheslav','portrait','автор','вячеслав','leadux']
EXCLUDE={'node_modules','.git','.next','build','dist','vendor'}
ap=argparse.ArgumentParser(); ap.add_argument('roots',nargs='+'); ap.add_argument('--max-results',type=int,default=100)
args=ap.parse_args(); matches=[]
for root in args.roots:
    r=pathlib.Path(root).expanduser()
    if not r.exists(): continue
    for current,dirs,files in os.walk(r):
        dirs[:]=[d for d in dirs if d not in EXCLUDE]
        for name in files:
            fp=pathlib.Path(current)/name
            if fp.suffix.lower() not in MEDIA: continue
            if any(k in str(fp).lower() for k in TOKENS):
                matches.append({'path':str(fp),'extension':fp.suffix.lower(),'bytes':fp.stat().st_size,'identity_verified':False,'alpha_verified':False})
                if len(matches)>=args.max_results: break
        if len(matches)>=args.max_results: break
print(json.dumps({'scan_roots':args.roots,'candidates':matches,'count':len(matches),'caution':'No identity or alpha verification. Inspect each asset manually.'},ensure_ascii=False,indent=2))
