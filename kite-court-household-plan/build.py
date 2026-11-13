css=open('src/style.css').read(); eng=open('src/engine.js').read(); ui=open('src/ui.js').read()
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Kite Court household plan</title>
<meta name="theme-color" content="#2F5BEA">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,650;12..96,700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js"></script>
<script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js" defer></script>
<style>{css}</style>
</head>
<body>
<div class="app">
  <aside class="side">
    <div class="brand"><svg class="brand-mark" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 2 31 17 17 32 3 17z" fill="var(--dom)"/><path d="M17 2 31 17 17 32z" fill="var(--sid)"/><path d="M17 32v-30" stroke="var(--surface)" stroke-width="1.5"/></svg><div><b>Kite Court</b><span>Dom & Sidney’s plan</span></div></div>
    <nav class="nav" id="nav" aria-label="Sections"></nav>
    <div class="side-foot"><span id="saved" class="saved">Saved on this device</span></div>
  </aside>
  <main class="main"><div class="topbar" id="topbar"></div><div id="banner"></div><div id="view"></div></main>
</div>
<nav class="bnav" id="bnav" aria-label="Sections"></nav>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
{eng}
</script>
<script>
{ui}
</script>
<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {{}});</script>
</body>
</html>'''
open('index.html','w').write(html)
print(len(html))
