"""正式な網址が決まったら、このファイルと同じフォルダで次のように実行する。

    python3 set-domain.py https://www.example.jp

各ページの __SITE_URL__ を網址に置き換え、検索エンジン用の sitemap.xml と robots.txt を作る。
"""
import sys
from pathlib import Path

PAGES = ['/', '/rooms.html', '/access.html', '/faq.html']
LANGS = ['en', 'zh-Hant', 'ko', 'th', 'vi']

if len(sys.argv) != 2 or not sys.argv[1].startswith('http'):
    sys.exit('使い方: python3 set-domain.py https://www.example.jp')

site = sys.argv[1].rstrip('/')
root = Path(__file__).parent

changed = 0
for page in root.glob('*.html'):
    text = page.read_text(encoding='utf-8')
    if '__SITE_URL__' in text:
        page.write_text(text.replace('__SITE_URL__', site), encoding='utf-8')
        changed += 1

urls = []
for path in PAGES:
    urls.append(f'  <url><loc>{site}{path}</loc></url>')
    urls += [f'  <url><loc>{site}{path}?lang={lang}</loc></url>' for lang in LANGS]
(root / 'sitemap.xml').write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + '\n'.join(urls) + '\n</urlset>\n', encoding='utf-8')
(root / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {site}/sitemap.xml\n', encoding='utf-8')

print(f'{changed} 個のページに網址を設定し、sitemap.xml と robots.txt を作成しました。')
