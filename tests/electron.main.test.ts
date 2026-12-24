// @vitest-environment node
import { beforeAll, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, (event: unknown, args: unknown) => void>,
  server_options: [] as any[],
  sent: [] as any[],
}))
vi.mock('electron', () => ({
  app: {
    getName: () => 'mimiuchi',
    setAppUserModelId: () => {},
    disableHardwareAcceleration: () => {},
    requestSingleInstanceLock: () => true,
    whenReady: () => new Promise(() => {}), // never ready: no window
    on: () => {},
  },
  ipcMain: {
    on: (channel: string, handler: any) => mocks.handlers[channel] = handler,
    handle: () => {},
  },
  BrowserWindow: class {},
  shell: {},
}))
vi.mock('electron-store', () => ({
  default: class {
    get() {}
  },
}))
vi.mock('ws', () => ({
  WebSocket: class {},
  WebSocketServer: class {
    constructor(options: any) {
      mocks.server_options.push(options)
    }
  },
}))
vi.mock('node-osc', () => ({
  Bundle: class {
    constructor(public value: any) {}
  },
  Client: class {
    async send(bundle: any) {
      mocks.sent.push(bundle.value)
    }

    async close() {}
  },
}))

beforeAll(async () => {
  await import('../electron/main/index')
})

it('accepts WebSocket connections from other devices', () => {
  mocks.handlers['start-mimiuchi-websocketserver'](null, 7714)
  expect(mocks.server_options).toEqual([{ port: 7714 }]) // no host: every interface
})

it('sends each text once when several arrive while the queue is running', async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const send = (transcript: string) => mocks.handlers['send-text-event'](null, JSON.stringify({ transcript, hide_ui: true, sfx: true }))
  send(`${'a'.repeat(140)}b`) // two messages
  send('second')
  send('third')
  await vi.advanceTimersByTimeAsync(60_000)
  vi.useRealTimers()
  const texts = mocks.sent.filter(([route]) => route === '/chatbox/input').map(([, text]) => text.replace(' ...', ''))
  expect(texts).toEqual(['a'.repeat(140), 'b', 'second', 'third'])
})
