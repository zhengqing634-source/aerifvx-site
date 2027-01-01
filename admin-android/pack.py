"""Package the isolated web admin. Only an explicit signed release writes the cloud channel."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WEB = ROOT / 'dist-admin'
CHANNEL = ROOT / 'public' / 'updates' / 'admin'
version = json.loads((HERE / 'version.json').read_text())
parser = argparse.ArgumentParser()
parser.add_argument('destination', type=Path)
parser.add_argument('--publish', action='store_true', help='Stage a signed web release in public/updates/admin')
args = parser.parse_args()
out = args.destination
out.mkdir(exist_ok=True, parents=True)
files = sorted(p.relative_to(WEB).as_posix() for p in WEB.rglob('*') if p.is_file())
if 'index.html' not in files or len(files) > 40 or not any(p.endswith('.js') for p in files):
    raise SystemExit('Run npm run build:admin-apk first')
with zipfile.ZipFile(out/'admin.zip','w') as archive:
    for name in files:
        if name != 'index.html' and not re.fullmatch(r'assets/[A-Za-z0-9_-]+\.(?:js|css|svg|png|woff2?)',name):
            raise SystemExit('Unexpected web asset: ' + name)
        archive.writestr(zipfile.ZipInfo(name), (WEB/name).read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
binary = (out/'admin.zip').read_bytes()
sha = hashlib.sha256(binary).hexdigest()
(out/'release-public.pem').write_bytes((HERE/'release-public.pem').read_bytes())
(out/'webVersion').write_text(str(version['webVersion']))
print('Admin web package', version['name'], len(binary), sha)
if args.publish:
    if len(binary)>4*1024*1024:
        raise SystemExit('Admin ZIP exceeds download budget')
    CHANNEL.mkdir(exist_ok=True,parents=True)
    file = CHANNEL / 'stable.json'
    if file.exists():
        last=json.loads(file.read_text())
        if version['webVersion']<last['version'] or (version['webVersion']==last['version'] and last['sha256']!=sha):
            raise SystemExit('Increment webVersion for a new bundle')
    message = ('aerifvx-admin-cloud-v1\n%d\n%d\n%s\n%d\n' % (version['webVersion'], version['minShell'],sha,len(binary))).encode()
    signature=subprocess.run(['openssl','dgst','-sha256','-sign',os.environ['ADMIN_WEB_SIGNING_KEY']],input=message,stdout=subprocess.PIPE,check=True).stdout
    verify=out.parent/'signature.bin'
    verify.write_bytes(signature)
    subprocess.run(['openssl','dgst','-sha256','-verify',str(HERE/'release-public.pem'),'-signature',str(verify)],input=message,check=True)
    verify.unlink()
    manifest=dict(version=version['webVersion'],minShell=version['minShell'],sha256=sha,size=len(binary),
                  signature=base64.b64encode(signature).decode('ascii'))
    (CHANNEL/(sha+'.zip')).write_bytes(binary)
    file.write_text(json.dumps(manifest,indent=2)+'\n')
