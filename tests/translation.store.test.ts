import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { useDefaultStore } from '@/stores/default'
import { useLogsStore } from '@/stores/logs'
import { useSpeechStore } from '@/stores/speech'
import { useTranslationStore } from '@/stores/translation'

interface FakeWorker {
  postMessage: ReturnType<typeof vi.fn>
  terminate: ReturnType<typeof vi.fn>
  onmessage: (event: { data: any }) => void
}
const workers = vi.hoisted(() => [] as FakeWorker[])
vi.mock('@/workers/translation.worker.ts?worker', () => ({
  default: class {
    postMessage = vi.fn()
    terminate = vi.fn()
    constructor() {
      workers.push(this as any)
    }
  },
}))

const requests = (worker: FakeWorker) => worker.postMessage.mock.calls.map(([{ index }]) => index)

function add_final_log(transcript: string) {
  useLogsStore().logs.push({ transcript, isFinal: true, translate: true, isTranslationFinal: false, hide: 0 })
}

beforeEach(() => {
  setActivePinia(createPinia())
  workers.length = 0
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it('shows the progress of the whole download, not of each file', () => {
  const store = useTranslationStore()
  store.translate('hello', 0)
  workers[0].onmessage({ data: { status: 'progress_total', progress: 40 } })
  workers[0].onmessage({ data: { status: 'progress', file: 'config.json', progress: 100 } })
  expect(store.download).toBe(40)
  workers[0].onmessage({ data: { status: 'ready' } })
  expect(store.download).toBe(-1)
})

it('gives up on every waiting text when the worker fails, tells the user, then uses a new worker', () => {
  const store = useTranslationStore()
  add_final_log('one')
  add_final_log('two')
  store.translate('one', 0)
  store.translate('two', 1)
  workers[0].onmessage({ data: { status: 'progress_total', progress: 40 } })
  workers[0].onmessage({ data: { status: 'error', error: 'std::bad_alloc', index: 0 } })

  expect(workers[0].terminate).toHaveBeenCalled()
  expect(store.download).toBe(-1)
  expect(useLogsStore().logs.map(log => log.translate)).toEqual([false, false])
  expect(useDefaultStore().snackbar).toMatchObject({ enabled: true, type: 'error' })

  store.translate('three', 2)
  expect(requests(workers[1])).toEqual([2])
})

it('reads the text aloud once, not again when its translation arrives', async () => {
  const speech = useSpeechStore()
  const speak = vi.fn()
  useDefaultStore().speech = { speak } as any
  speech.tts = { ...speech.tts, enabled: true, type: 'webspeech', voice: 'any' }
  useTranslationStore().enabled = true

  await speech.on_submit({ transcript: 'hello', isFinal: true, translate: false, isTranslationFinal: false, hide: 0 }, 0)
  workers[0].onmessage({ data: { status: 'complete', output: [{ translation_text: 'bonjour' }], index: 0 } })

  expect(useLogsStore().logs[0]).toMatchObject({ translation: 'bonjour', isTranslationFinal: true })
  expect(speak.mock.calls).toEqual([['hello']])
})
