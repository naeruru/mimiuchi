// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { WebSocket, WebSocketServer } from 'ws'
import { empty_queue } from '../electron/main/modules/osc'
import { initialize_wsserver } from '../electron/main/modules/wsserver'

const osc = vi.hoisted(() => ({ sent: [] as any[], opened: 0, closed: 0 }))
vi.mock('node-osc', () => ({
  Bundle: class {
    constructor(public value: any) {}
  },
  Client: class {
    constructor() {
      osc.opened++
    }

    async send(bundle: any) {
      osc.sent.push(bundle.value)
    }

    async close() {
      osc.closed++
    }
  },
}))

beforeEach(() => {
  Object.assign(osc, { sent: [], opened: 0, closed: 0 })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.useRealTimers())

it('sends the queued texts one after the other, and closes every OSC socket', async () => {
  vi.useFakeTimers()
  const done = vi.fn()
  empty_queue(['one', 'two'], true, true, 8, done)
  expect(done).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(8000)
  expect(osc.sent.filter(v => v[0] === '/chatbox/input').map(v => v[1])).toEqual(['one ...', 'two'])
  expect(done).toHaveBeenCalledTimes(1)
  expect(osc.closed).toBe(osc.opened)
})

it('ignores malformed WebSocket messages and still relays the next ones', async () => {
  const win = { webContents: { send: vi.fn() } }
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await new Promise(resolve => server.once('listening', resolve))
  await initialize_wsserver(win as any, server)
  const client = new WebSocket(`ws://127.0.0.1:${(server.address() as any).port}`)
  await new Promise(resolve => client.once('open', resolve))
  client.send('{ not json')
  client.send('null')
  client.send('{"type":"text","data":{"transcript":"hello"}}')
  await vi.waitFor(() => expect(win.webContents.send).toHaveBeenCalledWith('receive-text-event', '{"transcript":"hello"}'))
  client.terminate()
  await new Promise(resolve => server.close(resolve))
})

it('allows every IPC channel used by the interface', () => {
  const read_all = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(?:ts|vue)$/.test(file))
    .map(file => readFileSync(join(dir, file), 'utf8'))
    .join('\n')
  const preload = readFileSync('electron/preload/index.ts', 'utf8')
  const allowed = (name: string) => preload.match(new RegExp(`${name} = new Set\\(\\[([^\\]]*)`))![1].match(/[\w-]+/g)!
  const channels = {
    on: allowed('RECEIVE_CHANNELS'),
    removeListener: allowed('RECEIVE_CHANNELS'),
    send: allowed('SEND_CHANNELS'),
    invoke: allowed('INVOKE_CHANNELS'),
  }
  const calls = [...read_all('src').matchAll(/ipcRenderer\.(on|removeListener|send|invoke)\('([^']+)'/g)]
  expect(calls.length).toBeGreaterThan(20)
  for (const [, method, channel] of calls)
    expect(channels[method as keyof typeof channels], `${method}('${channel}')`).toContain(channel)
})
