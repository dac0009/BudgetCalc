"""Bundle src/ into index.html. Run: python3 build.py"""
css = open('src/style.css').read()
engine = open('src/engine.js').read()
sync = open('src/sync.js').read()
ui = open('src/ui.js').read()

html = f'''<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Money</title>
<meta name="theme-color" content="#001830">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="My Money"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<style>{css}</style>
</head>
<body>
<div class="app">
  <aside class="side">
    <div class="brand"><img class="brand-mark" src="icon-192.png" alt=""><div><b>My Money</b><span>Your money, sorted</span></div></div>
    <nav class="nav" id="nav" aria-label="Sections"></nav>
    <span id="saved" class="saved">Saved on this device</span>
  </aside>
  <main class="main"><div class="topbar" id="topbar"></div><div id="view"></div></main>
</div>
<nav class="bnav" id="bnav" aria-label="Sections"></nav>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
{engine}
</script>
<script>
{ui}
</script>
<script>
{sync}
</script>
<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {{}});</script>
</body>
</html>
'''
open('index.html', 'w').write(html)
print(f'index.html: {len(html):,} bytes')
