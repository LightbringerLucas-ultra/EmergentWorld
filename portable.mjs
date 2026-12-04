import { readFileSync, writeFileSync } from 'node:fs'
const read = (p) => readFileSync('dist/' + p, 'utf8')
// Preserve the distributed notice bytes across LF and CRLF source checkouts.
const raw = readFileSync('NOTICES.txt', 'utf8').replace(/\r?\n/g, '\r\n')
const license = readFileSync('LICENSE', 'utf8').replace(/\r?\n/g, '\r\n')
const notices = (license + '\r\n' + raw).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const html = read('index.html')
  .replace('</body>', () => '<template id="licenses">' + notices + '</template></body>')
  .replace(
    /<script [^>]*src="([^"]+)"[^>]*><\/script>/g,
    (_, p) => '<script type="module">' + read(p).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, p) => '<style>' + read(p) + '</style>')
writeFileSync('dist/文明涌现.html', html)
writeFileSync('dist/NOTICES.txt', raw)
writeFileSync('dist/LICENSE', license)
