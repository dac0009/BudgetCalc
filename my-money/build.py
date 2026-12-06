"""Bundle src/ into index.html. Run: python3 build.py"""
css = open('src/style.css').read()
engine = open('src/engine.js').read()
ui = open('src/ui.js').read()

html = f'''<!DOCTYPE html>
<html lang="en" data-theme="dark" data-pal="french">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Money</title>
<meta name="theme-color" content="#121519">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Jost:wght@400;500;600&display=swap" rel="stylesheet">
<style>{css}</style>
</head>
<body>
<div class="app">
  <aside class="side">
    <div class="brand"><svg class="brand-mark" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="var(--accent)"/><circle cx="17" cy="17" r="11" fill="none" stroke="var(--bg)" stroke-width="1.2"/><text x="17" y="23.5" text-anchor="middle" font-family="Georgia,serif" font-size="18" font-weight="700" fill="var(--bg)">$</text></svg><div><b>My Money</b><span>Spending, bills, debt &amp; investing</span></div></div>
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
<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {{}});</script>
</body>
</html>
'''
open('index.html', 'w').write(html)
print(f'index.html: {len(html):,} bytes')
