#!/usr/bin/env python3
"""Validate JSON handoff shape, timings, references, sticker integrity.
Only checks the contract, not research truth or artistic quality.
"""
import argparse, json, pathlib, sys

def validate(document, schema):
    errors=[]
    try:
        import jsonschema
        validator=jsonschema.Draft202012Validator(schema)
        errors.extend(f"schema: {e.message} at {'.'.join(str(p) for p in e.path)}" for e in validator.iter_errors(document))
    except ImportError:
        for name in schema.get('required',[]):
            if name not in document: errors.append('missing '+name)
    duration=document.get('project',{}).get('duration_sec',0)
    shots=document.get('shots',[])
    ids=[s.get('id') for s in shots]
    if len(ids)!=len(set(ids)): errors.append('duplicate shot ids')
    asset_ids={a.get('id') for a in document.get('assets',[])}
    if len(asset_ids)!=len(document.get('assets',[])): errors.append('duplicate asset ids')
    last=0
    for s in shots:
        a,b=s.get('start_sec',0),s.get('end_sec',0)
        if b<=a: errors.append(f"{s.get('id')}: end <= start")
        if abs(a-last)>0.034: errors.append(f"{s.get('id')}: timeline gap/overlap: start {a}, expected {last}")
        last=b
        for aid in s.get('asset_ids',[]):
            if aid not in asset_ids: errors.append(f"{s.get('id')}: unknown asset {aid}")
    if abs(last-duration)>0.034: errors.append(f"duration mismatch {last} vs {duration}")
    sticker=document.get('author_stickers',{})
    for p in sticker.get('placements',[]):
        if p.get('shot_id') not in ids: errors.append(f"sticker has unknown shot: {p.get('shot_id')}")
        shot=next((s for s in shots if s.get('id')==p.get('shot_id')),None)
        if shot and not (shot.get('start_sec',0) <= p.get('start_sec',-1) < p.get('end_sec',-1) <= shot.get('end_sec',0)):
            errors.append(f"sticker timing outside shot {p.get('shot_id')}")
    if sticker.get('asset_status')=='found_verified' and not sticker.get('asset_paths'): errors.append('sticker marked verified without paths')
    if document.get('research_status')=='verified' and not any(c.get('status')=='verified' for c in document.get('source_claims',[])):
        errors.append('research verified but no verified claim')
    for c in document.get('source_claims',[]):
        if c.get('status')=='verified' and c.get('kind')=='fact' and not c.get('sources'):
            errors.append(f"claim {c.get('id')} is verified without source")
    return errors

if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('handoff',help='path to director-handoff.json'); args=ap.parse_args()
    path=pathlib.Path(args.handoff)
    d=json.loads(path.read_text(encoding='utf8'))
    schema=json.loads((pathlib.Path(__file__).resolve().parents[1]/'schemas'/'director-handoff.schema.json').read_text(encoding='utf8'))
    errors=validate(d,schema)
    for e in errors: print('FAIL:',e)
    if errors: sys.exit(1)
    print('PASS: contract & timeline checks (NOT factual verification or visual QA)')
