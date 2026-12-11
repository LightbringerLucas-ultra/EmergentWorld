export function layoutRandom(s: string) {
  let z = 17
  for (const c of s) z = Math.imul(z, 31) + c.charCodeAt(0)
  return () => {
    z = (Math.imul(1664525, z) + 1013904223) >>> 0
    return z / 4294967296
  }
}

