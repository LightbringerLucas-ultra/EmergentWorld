import { create, step, validate, type World } from './core'
import type { Request, Reply } from './protocol'

let world: World | undefined
self.onmessage = ({ data: { id, command } }: MessageEvent<Request>) => {
  const send = (reply: Reply) => self.postMessage(reply)
  try {
    switch (command.type) {
      case 'create':
        world = create(command.seed)
        break
      case 'restore':
        world = validate(command.data)
        break
      case 'advance': {
        if (!world || !Number.isInteger(command.count) || command.count < 1 || command.count > 400)
          throw new Error('无效的推进请求')
        const { map, ...dynamic } = world
        const next = { ...structuredClone(dynamic), map }
        for (let i = 0; i < command.count; i++) step(next)
        world = next
        const { map: _, ...state } = next
        send({ id, type: 'update', state })
        return
      }
      default:
        throw new Error('未知请求')
    }
    send({ id, type: 'world', world })
  } catch (error) {
    send({ id, type: 'error', message: error instanceof Error ? error.message : '模拟失败' })
  }
}
