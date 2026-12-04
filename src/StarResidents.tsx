import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Person } from './core/people'
import { pen, surface, type C } from './map/draw'
import { personSprite } from './map/resident'
import './starResidents.css'

const width = 288,
  pitch = 24,
  rim = 39
function seat(index: number, total: number) {
  const row = Math.floor(index / 12)
  const take = Math.min(total - row * 12, 12)
  return { x: width / 2 + ((index % 12) - (take - 1) / 2) * 22, y: rim + row * pitch + 20 }
}
function night(c: C) {
  const { r, p, o } = pen(c)
  r('#182344', 0, 0, width, rim)
  r('#243559', 0, 16, width, 24)
  p('#384470', 0, 17, 132, 23, 255, 10, 320, 14, 320, 17, 240, 15, 147, 33, 0, 24)
  for (let i = 0; i < 62; i++) r(i % 3 ? '#a7d5ff' : '#ffedaf', (i * 19) % width, (i * i * 19) % 32, 1, 1)
  o('#ffe2a8', 246, 16, 10, 10)
  o('#e38377', 248, 18, 9, 8)
  p('#efaa72', 239, 20, 249, 14, 255, 13, 254, 16, 240, 22)
}
function cabin(c: C, height: number) {
  const { r, p } = pen(c)
  night(c)
  // Glazed canopy, ribs, reading lights, and inset floor strips.
  for (let x = 6; x < width; x += 52) {
    p('#1a2a3b', x + 4, 0, x + 9, 0, x + 2, 33, x - 5, 33)
    p('#6686a2', x + 7, 0, x + 9, 0, x + 2, 32, x, 32)
    r('#19243b', x + 12, 0, 30, 5)
    r('#6ddbd8', x + 15, 3, 24, 2)
  }
  r('#18364f', 0, 31, width, 9)
  r('#68afc5', 0, 31, width, 2)
  for (let x = 23; x < width; x += 16) {
    r('#57dbdb', x, 35, 8, 1)
    r('#fbcc73', x + 9, 35, 3, 1)
  }
  for (let y = rim; y < height; y += pitch) {
    r('#3b526c', 0, y, width, pitch)
    r('#283953', 0, y, width, 3)
    r('#879cad', 0, y + 3, width, 1)
    for (let x = 18; x < width - 12; x += pitch) {
      r('#334863', x, y + 5, 1, 18)
      r('#465c79', x + 2, y + 19, 20, 2)
    }
    for (const x of [0, width - 13]) {
      r('#24314f', x, y, 13, pitch)
      r('#537193', x + 1, y, 10, 22)
      r('#8caec7', x + 1, y, 10, 2)
      r('#71f4e2', x + 4, y + 5, 5, 8)
      r('#243853', x + 4, y + 15, 5, 4)
    }
  }
}
function habitat(c: C, height: number) {
  const { r, p, o } = pen(c)
  night(c)
  p(
    '#884b63',
    0,
    19,
    32,
    24,
    58,
    14,
    94,
    30,
    112,
    24,
    135,
    30,
    178,
    19,
    218,
    28,
    262,
    19,
    311,
    26,
    324,
    19,
    324,
    41,
    0,
    41,
  )
  p(
    '#ca775e',
    0,
    28,
    26,
    28,
    58,
    14,
    44,
    27,
    67,
    29,
    82,
    34,
    167,
    25,
    224,
    35,
    282,
    27,
    323,
    30,
    324,
    41,
    0,
    41,
  )
  for (let x = 8; x < width; x += 44) {
    p('#476c8b', x + 5, 0, x + 8, 0, x - 1, 37, x - 5, 37)
    p('#aadfcd', x + 7, 0, x + 9, 0, x, 37, x - 2, 37)
  }
  r('#385467', 0, 35, width, 4)
  r('#daead3', 0, 34, width, 2)
  for (let y = rim; y < height; y += pitch) {
    r('#769284', 0, y, width, pitch)
    r('#365061', 0, y, width, 3)
    r('#a9c4a1', 0, y + 3, width, 2)
    for (let x = 18; x < width - 18; x += 12) r('#6d897e', x, y + 7, 1, 16)
    for (const x of [2, width - 16]) {
      r('#41576b', x, y + 5, 14, 15)
      r('#d6a15f', x + 1, y + 11, 12, 7)
      r('#efd491', x + 1, y + 11, 12, 2)
      o('#255349', x + 7, y + 8, 6, 4)
      p('#41ba80', x + 7, y + 10, x + 2, y + 7, x + 3, y + 2, x + 6, y + 5)
      p('#b5d85c', x + 7, y + 10, x + 8, y + 3, x + 13, y + 2, x + 10, y + 7)
    }
  }
}
function paint(c: C, flight: boolean, people: Person[], height: number) {
  let child: C | undefined
  c.imageSmoothingEnabled = false
  if (flight) cabin(c, height)
  else habitat(c, height)
  const { r, o } = pen(c)
  people.forEach((v, i) => {
    const { x, y } = seat(i, people.length)
    if (flight) {
      r('#263247', x - 8, y - 13, 16, 12)
      r('#426e8d', x - 7, y - 14, 14, 12)
      r('#72b2c4', x - 7, y - 14, 14, 2)
    }
    o('#1626348d', x, y, 6, 2)
    c.save()
    c.translate(x, y)
    if (v.age < 64) {
      // Keep the face at native pixel resolution. Shorten the lower body
      // without fractional transforms, which blur small sprites in Firefox.
      child ??= surface(10, 15)
      child.clearRect(0, 0, 10, 15)
      child.save()
      child.translate(5, 15)
      personSprite(child, v, 0, false, false)
      child.restore()
      c.drawImage(child.canvas, 0, 0, 10, 10, -5, -13, 10, 10)
      c.drawImage(child.canvas, 0, 12, 10, 3, -5, -3, 10, 3)
    } else personSprite(c, v, 0, false, false)
    c.restore()
  })
  r('#314158', 0, height - 4, width, 4)
}
const label = (p: Person) => p.name + ' #' + p.id
export function StarResidents({
  people,
  flight,
  inspect,
  targetId,
}: {
  people: Person[]
  flight: boolean
  inspect: (id: number) => void
  targetId?: number
}) {
  const [zoom, magnify] = useState(targetId === undefined ? 2 : 3)
  const [hover, show] = useState<number>()
  const frame = useRef<HTMLDivElement>(null)
  const selected = people.findIndex((p) => p.id === targetId)
  const person = people.find((p) => p.id === hover) ?? people[selected]
  const room = flight ? '飞船客舱' : '曙港穹顶'
  const height = rim + Math.ceil(people.length / 12) * pitch + 5
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (c) paint(c, flight, people, height)
  }, [people, flight, height])
  useEffect(() => {
    const box = frame.current
    if (!box) return
    if (selected >= 0)
      box.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center', inline: 'center' })
    else box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
  }, [selected, targetId, zoom, people.length])
  if (!people.length) return null
  return (
    <section className="occupants" aria-label={room}>
      <header>
        <strong>
          {room} · {people.length} 人
        </strong>
        <button aria-label="缩小星际人物" disabled={zoom <= 1} onClick={() => magnify(zoom - 1)}>
          <Minus size={14} />
        </button>
        <output>{zoom}×</output>
        <button aria-label="放大星际人物" disabled={zoom >= 4} onClick={() => magnify(zoom + 1)}>
          <Plus size={14} />
        </button>
      </header>
      <div className="star-frame" ref={frame}>
        <div style={{ width: width * zoom, height: height * zoom }}>
          <canvas ref={canvas} width={width} height={height} aria-hidden />
          {people.map((v, i) => {
            const { x, y } = seat(i, people.length)
            return (
              <button
                key={v.id}
                aria-current={targetId === v.id ? 'true' : undefined}
                aria-label={'传记 ' + label(v)}
                title={label(v)}
                onClick={() => inspect(v.id)}
                onMouseEnter={() => show(v.id)}
                onFocus={() => show(v.id)}
                onMouseLeave={() => show(undefined)}
                onBlur={() => show(undefined)}
                style={{ left: (x - 10) * zoom, top: (y - 18) * zoom, width: 20 * zoom, height: 22 * zoom }}
              />
            )
          })}
        </div>
      </div>
      <p>
        {person
          ? label(person) +
            ' · ' +
            Math.floor(person.age / 4) +
            ' 岁 · ' +
            (person.age < 64 ? '成长中' : person.job) +
            '　'
          : ''}
        站位为示意。点人物查看传记，放大后可滚动。
      </p>
    </section>
  )
}
