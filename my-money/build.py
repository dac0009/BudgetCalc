"""Bundle src/ into index.html. Run: python3 build.py"""
import re

css = open('src/style.css').read()
engine = open('src/engine.js').read()
ui = open('src/ui.js').read() + '\n' + open('src/sync.js').read()
version = re.search(r"VERSION = 'mymoney-(v\d+)'", open('sw.js').read()).group(1)

html = f'''<!DOCTYPE html>
<html lang="en" data-theme="ledger" class="paper">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CashOut</title>
<meta name="theme-color" content="#EDE6D6">
<link rel="preload" href="fonts/instrument-serif.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="CashOut"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<style>{css}</style>
</head>
<body>
<header id="top"></header>
<main id="view"></main>
<div id="fab"></div>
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

# The alerts function on the server runs the same engine, as an ES module.
open('supabase/functions/cashout-alerts/engine.js', 'w').write('// Built from src/engine.js by build.py. Do not edit.\n' + engine + '\nexport { load, alertsNow };\n')
