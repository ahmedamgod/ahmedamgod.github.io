#!/usr/bin/env python3
"""فهّمني → نيرسورا: يلزق أجزاء الفيديو اللي اترفعت (release nursora-videos, أسماء <base>.p000…) في فيديو واحد،
يرفعه، يكتب رابطه في nursy/videos.json، يمسح الأجزاء والفيديو القديم بتاع نفس الدرس، ويمسح طلب الطابور.
بيشتغل من .github/workflows/nursora-join.yml لما فهّمني يكتب ملف في nursy/videos-queue/."""
import glob, json, os, subprocess, sys, tempfile

REPO = os.environ.get('GITHUB_REPOSITORY', 'ahmedamgod/ahmedamgod.github.io')
TAG = 'nursora-videos'

def sh(*a, check=True, capture=True):
    r = subprocess.run(a, capture_output=capture, text=True)
    if check and r.returncode:
        raise RuntimeError(' '.join(a) + '\n' + (r.stderr or ''))
    return r.stdout if capture else ''

def assets():
    out, page = [], 1
    rel = json.loads(sh('gh', 'api', f'repos/{REPO}/releases/tags/{TAG}'))
    while True:
        a = json.loads(sh('gh', 'api', f'repos/{REPO}/releases/{rel["id"]}/assets?per_page=100&page={page}'))
        out += a
        if len(a) < 100: return out
        page += 1

done = []
for qf in sorted(glob.glob('nursy/videos-queue/*.json')):
    q = json.load(open(qf, encoding='utf-8'))
    base, n, key = q['base'], int(q['n']), q['key']
    names = [f'{base}.p{i:03d}' for i in range(n)]
    have = {a['name']: a for a in assets()}
    missing = [x for x in names if x not in have or have[x]['state'] != 'uploaded']
    if missing:
        print(f'{qf}: missing parts {missing[:5]}… skipped'); continue
    tmp = tempfile.mkdtemp()
    for x in names:
        sh('gh', 'release', 'download', TAG, '-R', REPO, '-p', x, '-D', tmp, '--clobber')
    out = os.path.join(tmp, f'{base}.{q.get("ext", "mp4")}')
    with open(out, 'wb') as w:
        for x in names:
            w.write(open(os.path.join(tmp, x), 'rb').read())
    size = os.path.getsize(out)
    if q.get('size') and size != int(q['size']):
        print(f'{qf}: size {size} != {q["size"]}, skipped'); continue
    name = os.path.basename(out)
    if name in have: sh('gh', 'api', '-X', 'DELETE', f'repos/{REPO}/releases/assets/{have[name]["id"]}')
    sh('gh', 'release', 'upload', TAG, out, '-R', REPO)
    final = next(a for a in assets() if a['name'] == name)
    vj = 'nursy/videos.json'
    data = json.load(open(vj, encoding='utf-8')) if os.path.exists(vj) else {}
    old = data.get(key)
    data[key] = {'url': final['browser_download_url'], 'title': q.get('title', ''), 'date': q.get('date', ''),
                 'asset': final['id'], 'type': q.get('type', 'video/mp4'), 'base': base}
    with open(vj, 'w', encoding='utf-8') as f:
        f.write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
    for x in names:
        sh('gh', 'api', '-X', 'DELETE', f'repos/{REPO}/releases/assets/{have[x]["id"]}', check=False)
    if old and old.get('asset') and old.get('asset') != final['id']:
        sh('gh', 'api', '-X', 'DELETE', f'repos/{REPO}/releases/assets/{old["asset"]}', check=False)
    os.remove(qf)
    done.append(key)
    print(f'{key}: {name} ({size} bytes) linked')

# أجزاء قديمة متسابة (رفع ماكملش من أكتر من ٣ أيام) → تتمسح
import datetime
now = datetime.datetime.now(datetime.timezone.utc)
for a in assets():
    if '.p' in a['name'] and a['name'].rsplit('.p', 1)[-1].isdigit():
        age = now - datetime.datetime.fromisoformat(a['created_at'].replace('Z', '+00:00'))
        if age.days >= 3:
            sh('gh', 'api', '-X', 'DELETE', f'repos/{REPO}/releases/assets/{a["id"]}', check=False)

with open(os.environ.get('GITHUB_OUTPUT', '/dev/null'), 'a') as o:
    o.write('done=' + ' '.join(done) + '\n')
