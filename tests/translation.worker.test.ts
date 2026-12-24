import { beforeEach, expect, it, vi } from 'vitest'

const pipeline = vi.hoisted(() => vi.fn())
vi.mock('@huggingface/transformers', () => ({
  env: {},
  pipeline,
  TextStreamer: class {
    constructor(_tokenizer: unknown, public options: { callback_function: (text: string) => void }) {}
  },
}))

const posted: any[] = []

// A translator that streams two chunks, then returns the whole translation
function working_translator() {
  return Object.assign(vi.fn(async (text: string, { streamer }: any) => {
    streamer.options.callback_function('Bon')
    streamer.options.callback_function('jour')
    return [{ translation_text: `[${text}]` }]
  }), { tokenizer: {} })
}

function broken_translator() {
  return Object.assign(vi.fn(async () => {
    throw new Error('out of memory')
  }), { tokenizer: {} })
}

function send(index: number) {
  window.onmessage!({ data: { type: 'transformers-translate', text: `t${index}`, src_lang: 'a', tgt_lang: 'b', index } } as MessageEvent)
}

async function results(count: number) {
  await vi.waitFor(() => expect(posted.filter(m => m.status !== 'update')).toHaveLength(count))
  return posted.filter(m => m.status !== 'update')
}

beforeEach(async () => {
  posted.length = 0
  pipeline.mockReset()
  vi.spyOn(globalThis, 'postMessage').mockImplementation((message: any) => void posted.push(message))
  vi.resetModules()
  await import('@/workers/translation.worker')
})

it('streams the partial output, then the result', async () => {
  pipeline.mockResolvedValue(working_translator())
  send(3)
  await results(1)
  expect(posted).toEqual([
    { status: 'update', output: 'Bon', index: 3 },
    { status: 'update', output: 'Bonjour', index: 3 },
    { status: 'complete', output: [{ translation_text: '[t3]' }], index: 3 },
  ])
})

it('uses the only format that fits in the memory of a worker', async () => {
  pipeline.mockResolvedValue(working_translator())
  send(0)
  await results(1)
  expect(pipeline.mock.calls[0][2]).toMatchObject({ device: 'wasm', dtype: 'q8' })
})

it('loads the model once', async () => {
  pipeline.mockResolvedValue(working_translator())
  send(0)
  send(1)
  await results(2)
  expect(pipeline).toHaveBeenCalledTimes(1)
})

it('reports the error when the model cannot be loaded', async () => {
  pipeline.mockRejectedValue(new Error('offline'))
  send(4)
  expect(await results(1)).toEqual([{ status: 'error', error: 'Error: offline', index: 4 }])
})

it('reports the error when the loaded model fails to run', async () => {
  pipeline.mockResolvedValue(broken_translator())
  send(4)
  expect(await results(1)).toEqual([{ status: 'error', error: 'Error: out of memory', index: 4 }])
})

it('translates one text at a time', async () => {
  let running = 0
  let most = 0
  pipeline.mockResolvedValue(Object.assign(async () => {
    most = Math.max(most, ++running)
    await new Promise(resolve => setTimeout(resolve, 5))
    running--
    return [{ translation_text: '' }]
  }, { tokenizer: {} }))
  send(0)
  send(1)
  send(2)
  expect((await results(3)).map(m => m.index)).toEqual([0, 1, 2])
  expect(most).toBe(1)
})
