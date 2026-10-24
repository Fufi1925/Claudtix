"""Refresh immutable dashboard URLs after changing either public brand GIF."""
import hashlib
import json
from pathlib import Path

root=Path(__file__).resolve().parents[1]/'dashboard'
manifest=root/'lib/brand-asset-manifest.json'
data=json.loads(manifest.read_text())
for filename,entry in data.items():
    entry['hash']=hashlib.sha256((root/'public'/filename).read_bytes()).hexdigest()[:16]
manifest.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print('Brand asset URL manifest refreshed; image bytes unchanged.')
