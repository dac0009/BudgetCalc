import sys
css=open('src/style.css').read(); eng=open('src/engine.js').read(); ui=open('src/ui.js').read()
pwa = len(sys.argv)>1 and sys.argv[1]=='pwa'
head_pwa = '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon.svg">' if pwa else ''
sw = "<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(function(){});</script>" if pwa else ''
html=f'''<!DOCTYPE html>
<html lang="en" data-pal="french" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Kite Court ledger</title>
<meta name="theme-color" content="#121519">
<meta name="robots" content="noindex">
{head_pwa}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Jost:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>{css}</style>
</head>
<body>
<script>
{eng}
</script>
<script>
{ui}
</script>
{sw}
</body>
</html>'''
out = sys.argv[2] if len(sys.argv)>2 else '/mnt/user-data/outputs/household-plan.html'
open(out,'w').write(html); print(out, len(html))
