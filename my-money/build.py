"""Bundle src/ into index.html. Run: python3 build.py"""
import re

css = open('src/style.css').read()
engine = open('src/engine.js').read()
ui = open('src/ui.js').read()
version = re.search(r"VERSION = 'mymoney-(v\d+)'", open('sw.js').read()).group(1)

html = f'''<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Money</title>
<meta name="theme-color" content="#001A38">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="My Money"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="preload" href="fonts/fraunces.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin>
<style>{css}</style>
</head>
<body>
<header id="top"></header>
<main id="view"></main>
<nav class="bnav" id="bnav" aria-label="Sections"></nav>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
const APP_VERSION = '{version}';
{engine}
</script>
<script>
{ui}
</script>
<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {{}});</script>
</body>
</html>
'''
open('index.html', 'w').write(html)
print(f'index.html: {len(html):,} bytes ({version})')
