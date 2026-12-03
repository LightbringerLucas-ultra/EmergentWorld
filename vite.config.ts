import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export default defineConfig({
  base: './',
  build: { modulePreload: false, target: 'es2022' },
  plugins: [
    {
      // This game never plays video. Omit Phaser 3.90's separately licensed
      // requestVideoFrameCallback shim from the distributed build.
      name: 'omit-unused-video-shim',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/phaser/dist/phaser.esm.js') && !id.endsWith('/phaser/dist/phaser.js')) return
        const file = resolve(dirname(id), '../src/polyfills/requestVideoFrame.js')
        const shim = readFileSync(file, 'utf8').trim().replace(/\r\n/g, '\n')
        const parts = code.replace(/\r\n/g, '\n').split(shim)
        if (!shim || parts.length !== 2) this.error('Phaser video shim changed. Review NOTICES.txt.')
        return { code: parts.join(''), map: null }
      },
      generateBundle(_, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk' && output.code.includes('_rvfcpolyfillmap')) {
            this.error('Unexpected Phaser video shim in release bundle.')
          }
        }
      },
    },
  ],
})
