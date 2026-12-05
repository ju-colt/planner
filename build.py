#!/usr/bin/env python3
"""Сборка планера Джу.

python3 build.py          — собрать hifz/hifz.js и hifz/hifz-maps.js (их Тильда подгружает с jsDelivr)
                            и, если есть config.json, — готовые блоки для Тильды в папке dist/.

config.json (в репозиторий не попадает, см. config.example.json):
  api_url     — ссылка веб-приложения Apps Script
  hifz_base   — откуда грузить журнал хифза (по умолчанию jsDelivr из этого репозитория)
  hifz_seed   — необязательно: путь к JSON журнала для первого переноса в таблицу
  fonts_part  — необязательно: путь к части 1 (шрифты) для локального превью
"""
import json, os, datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)
read = lambda p: open(p, encoding='utf-8').read()

def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(s)
    print('  ->', os.path.relpath(p, ROOT), f'({len(s.encode())//1024} КБ)')

def build_hifz():
    w = read(P('hifz/src/wrapper.js'))
    parts = {
        '@@DATA@@': read(P('hifz/src/quran-data.js')),
        '@@CSS@@': json.dumps(read(P('hifz/src/style.css')), ensure_ascii=False),
        '@@CORE@@': read(P('hifz/src/app-core.js')),
        '@@VERSION@@': datetime.date.today().isoformat(),
    }
    for k, v in parts.items():
        assert w.count(k) == 1, k
        w = w.replace(k, v)
    write(P('hifz/hifz.js'), w)
    maps = json.loads(read(P('hifz/src/maps.json')))
    write(P('hifz/hifz-maps.js'), '/* Карты сур для журнала хифза. Собрано build.py */\nwindow.JPHifzMaps=' + json.dumps(maps, ensure_ascii=False) + ';\n')

def build_tilda():
    if not os.path.exists(P('config.json')):
        print('config.json нет — блоки для Тильды не собираю')
        return
    cfg = json.loads(read(P('config.json')))
    src = read(P('src/planner.html'))
    base = cfg.get('hifz_base') or 'https://cdn.jsdelivr.net/gh/ju-colt/planner@{sha}/hifz/'
    if '{sha}' in base:
        # закрепляем журнал на конкретном коммите: jsDelivr кэширует @main до 12 часов,
        # а ссылка на коммит всегда отдаёт ровно ту версию, с которой собран планер
        import subprocess
        sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT).decode().strip()
        dirty = subprocess.check_output(['git', 'status', '--porcelain', 'hifz/'], cwd=ROOT).decode().strip()
        if dirty: print('  ВНИМАНИЕ: hifz/ не закоммичен — сначала закоммить и запушь, потом собирай Тильду')
        base = base.replace('{sha}', sha)
    seed = read(cfg['hifz_seed']).strip() if cfg.get('hifz_seed') else 'null'
    def make(api, hbase, seed_json):
        out = src.replace("var API_URL = 'ВСТАВЬ_СЮДА_ССЫЛКУ';", f"var API_URL = '{api}';")
        out = out.replace("'@@HIFZ_BASE@@'", repr(hbase))
        out = out.replace("var HIFZ_SEED = null; /*@@HIFZ_SEED@@*/", f"var HIFZ_SEED = {seed_json};")
        assert '@@' not in out
        return out
    write(P('dist/part2-planner.txt'), make(cfg['api_url'], base, seed))
    if cfg.get('fonts_part'):
        demo = make('DEMO', '../hifz/', seed)
        write(P('dist/preview.html'), '<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Планер Джу</title></head><body style="margin:0;background:#150C0C">' + read(cfg['fonts_part']) + demo + '</body></html>')


SITE_HEAD = """<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Планер Джу</title>
<meta name="theme-color" content="#150C0C">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Планер">
<meta name="robots" content="noindex,nofollow">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<link rel="stylesheet" href="fonts.css">
</head><body style="margin:0;background:#150C0C">
"""
SITE_TAIL = """
<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>
</body></html>
"""
SW = """/* Планер Джу: офлайн-копия. Сначала сеть, без сети — последняя сохранённая версия. */
const C='planner-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r})
    .catch(()=>caches.match(e.request).then(r=>r||caches.match('./'))));
});
"""
MANIFEST = {"name": "Планер Джу", "short_name": "Планер", "start_url": "./", "scope": "./", "display": "standalone",
            "background_color": "#150C0C", "theme_color": "#150C0C",
            "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
                      {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}

def make_icons(out):
    """Иконка: wood brown, золотой полумесяц и звезда (без изображений живых существ)."""
    from PIL import Image, ImageDraw
    for size in (180, 192, 512):
        S = size * 4
        im = Image.new('RGB', (S, S), (21, 12, 12))
        d = ImageDraw.Draw(im)
        gold = (184, 151, 90)
        r = S * 0.30; cx, cy = S * 0.47, S * 0.52
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=gold)
        r2 = r * 0.86; ox, oy = cx + r * 0.42, cy - r * 0.22
        d.ellipse([ox - r2, oy - r2, ox + r2, oy + r2], fill=(21, 12, 12))
        sx, sy, sr = S * 0.70, S * 0.36, S * 0.07
        import math
        pts = []
        for k in range(10):
            ang = -math.pi / 2 + k * math.pi / 5
            rr = sr if k % 2 == 0 else sr * 0.42
            pts.append((sx + rr * math.cos(ang), sy + rr * math.sin(ang)))
        d.polygon(pts, fill=gold)
        d.rectangle([S * 0.06, S * 0.06, S * 0.94, S * 0.94], outline=(184, 151, 90), width=max(2, S // 160))
        im.resize((size, size), Image.LANCZOS).save(os.path.join(out, f'icon-{size}.png'))

def build_site():
    """Сайт для GitHub Pages: папка docs/ (Settings → Pages → main / docs)."""
    if not os.path.exists(P('config.json')):
        return
    cfg = json.loads(read(P('config.json')))
    if not cfg.get('fonts_part'):
        print('  нет fonts_part в config.json — сайт не собираю'); return
    out = P('docs'); os.makedirs(P('docs/hifz'), exist_ok=True)
    f = read(cfg['fonts_part'])
    fonts_css = f[f.index('<style>') + 7:f.index('</style>')]
    write(P('docs/fonts.css'), fonts_css)
    src = read(P('src/planner.html'))
    page = src.replace("var API_URL = 'ВСТАВЬ_СЮДА_ССЫЛКУ';", f"var API_URL = '{cfg['api_url']}';")
    page = page.replace("'@@HIFZ_BASE@@'", "'hifz/'")
    page = page.replace("var HIFZ_SEED = null; /*@@HIFZ_SEED@@*/", "var HIFZ_SEED = null;")
    assert '@@' not in page
    write(P('docs/index.html'), SITE_HEAD + page + SITE_TAIL)
    import shutil
    if os.path.isdir(P('src/assets')):
        shutil.copytree(P('src/assets'), P('docs/assets'), dirs_exist_ok=True)
    for name in ('hifz.js', 'hifz-maps.js'):
        write(P('docs/hifz/' + name), read(P('hifz/' + name)))
    write(P('docs/sw.js'), SW)
    write(P('docs/manifest.webmanifest'), json.dumps(MANIFEST, ensure_ascii=False, indent=1))
    write(P('docs/.nojekyll'), '')
    make_icons(out)

if __name__ == '__main__':
    print('Журнал хифза:'); build_hifz()
    print('Тильда:'); build_tilda()
    print('Сайт (GitHub Pages):'); build_site()
