import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vitest'
import migrate_to_config_v2 from '@/migration/migrate_to_config_v2'
import { useOSCStore } from '@/stores/osc'
import { useSpeechStore } from '@/stores/speech'

beforeEach(() => setActivePinia(createPinia()))

it.each([
  ['9001', 9001],
  [9002, 9002],
  [null, 9000], // NaN once saved as JSON
  [0, 9000],
  ['abc', 9000],
  [70000, 9000],
])('turns the saved OSC port %j into %i', (saved, expected) => {
  const store = useOSCStore()
  store.$patch({ port: saved, osc_profiles: { Default: [{ port: saved }], Other: [{ port: saved }] } } as any)
  migrate_to_config_v2()
  expect(store.port).toBe(expected)
  expect(store.osc_profiles.Default[0].port).toBe(expected)
  expect(store.osc_profiles.Other[0].port).toBe(expected)
})

it.each([
  [{ title: 'Web Speech API', value: 'webspeech' }],
  ['webspeech'],
  [null],
])('turns the saved speech-to-text type %j into text, and keeps the language', (saved) => {
  const store = useSpeechStore()
  store.$patch({ stt: { type: saved, language: 'fr-FR' } } as any)
  migrate_to_config_v2()
  expect(store.stt.type).toBe('webspeech')
  expect(store.stt.language).toBe('fr-FR')
})
