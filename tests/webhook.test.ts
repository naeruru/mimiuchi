import { expect, it, vi } from 'vitest'
import webhook from '@/helpers/webhook'

it('posts without CORS, so that any server receives the text', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await webhook.post('http://example.test/hook', { transcript: 'hello', isFinal: true })
  expect(fetch).toHaveBeenCalledWith('http://example.test/hook', expect.objectContaining({
    method: 'POST',
    mode: 'no-cors',
    body: '{"transcript":"hello","isFinal":true}',
  }))
})
