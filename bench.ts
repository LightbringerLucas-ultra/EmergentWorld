import { cpus } from 'node:os'
import { create, step, validate } from './src/core'

function measure(name: string, fn: (i: number) => void, iterations = 50) {
  const times: number[] = []
  for (let i = -5; i < iterations; i++) {
    const start = performance.now()
    fn(i)
    if (i >= 0) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  const pct = (p: number) => times[Math.ceil(p * iterations) - 1].toFixed(3)
  console.log(name, 'n=' + iterations, 'median=' + pct(0.5) + ' ms', 'p95=' + pct(0.95) + ' ms')
}

console.log(process.version, process.platform, cpus()[0].model)
console.log('144 x 96, 4 settlements, no renderer, 5 warmups per measurement')
measure('world generation', (i) => {
  create('bench-' + i)
})
const w = create()
measure('1000 seasons', () => {
  for (let i = 0; i < 1000; i++) step(w)
})
measure('save + restore', () => {
  validate(JSON.parse(JSON.stringify(w)))
})
console.log('save bytes', Buffer.byteLength(JSON.stringify(w)))
