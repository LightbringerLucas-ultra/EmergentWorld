import { readFileSync, writeFileSync } from 'node:fs'
const read = (p) => readFileSync('dist/' + p, 'utf8')
const notices = readFileSync('NOTICES.txt', 'utf8').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const html = read('index.html')
  .replace('</body>', () => '<template id="licenses">' + notices + '</template></body>')
  .replace(
    /<script [^>]*src="([^"]+)"[^>]*><\/script>/g,
    (_, p) => '<script type="module">' + read(p).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, p) => '<style>' + read(p) + '</style>')
writeFileSync('dist/文明涌现.html', html)
writeFileSync('dist/NOTICES.txt', readFileSync('NOTICES.txt'))
