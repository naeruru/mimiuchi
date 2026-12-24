import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { useDefaultStore } from '@/stores/default'
import { useSpeechStore } from '@/stores/speech'

const post = vi.hoisted(() => vi.fn())
vi.mock('@/helpers/fetch', () => ({ default: { post } }))
vi.mock('@/workers/translation.worker.ts?worker', () => ({ default: class {} }))

it('tries a second time when TikTok fails to generate the voice', async () => {
  setActivePinia(createPinia())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  post.mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce({ data: 'AAAA' })
  const audio = { src: '', ended: false, play: vi.fn() }
  useDefaultStore().audio = audio as any
  const speech = useSpeechStore()
  speech.tts.type = 'tiktok'

  await speech.speak('hello')

  expect(post).toHaveBeenCalledTimes(2)
  expect(useDefaultStore().audio.src).toBe('data:audio/mpeg;base64,AAAA')
  expect(audio.play).toHaveBeenCalledTimes(1)
})
