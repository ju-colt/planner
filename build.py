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

if __name__ == '__main__':
    print('Журнал хифза:'); build_hifz()
    print('Тильда:'); build_tilda()
