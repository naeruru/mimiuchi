import { useOSCStore } from '@/stores/osc'
import { useSpeechStore } from '@/stores/speech'

const DEFAULT_OSC_PORT = 9000

function to_port(value: unknown) {
  const port = Number(value)
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : DEFAULT_OSC_PORT
}

// Repairs settings saved by v0.5.0 and earlier
export default function migrate_to_config_v2() {
  const oscStore = useOSCStore()
  const speechStore = useSpeechStore()

  // Ports were saved as text, as 0, or as null (NaN in JSON)
  oscStore.$patch((state) => {
    state.port = to_port(state.port)
    Object.values(state.osc_profiles).forEach((triggers) => {
      triggers.forEach(trigger => trigger.port = to_port(trigger.port))
    })
  })

  // The speech-to-text type was saved as { title, value }
  speechStore.$patch((state) => {
    const type = state.stt.type as unknown
    if (typeof type !== 'string')
      state.stt.type = (type as { value?: string } | null)?.value ?? 'webspeech'
  })
}
