import type { TranslationRequest } from '@/workers/translation.worker'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { i18n } from '@/plugins/i18n'
import { useDefaultStore } from '@/stores/default'
import { useLogsStore } from '@/stores/logs'
import { useSpeechStore } from '@/stores/speech'
import TranslationWorker from '@/workers/translation.worker.ts?worker'

export const useTranslationStore = defineStore('translation', () => {
  const enabled = ref(false)
  const type = ref('Transformers.js')
  const source = ref('eng_Latn')
  const target = ref('jpn_Jpan')
  const download = ref(-1) // percent downloaded 0-100. -1 = done
  const show_original = ref(true)

  let worker: Worker | null = null
  const pending = new Set<number>() // indexes of the logs being translated

  function translate(text: string, index: number) {
    if (!worker) {
      worker = new TranslationWorker()
      worker.onmessage = event => onMessageReceived(event.data)
    }
    pending.add(index)
    const request: TranslationRequest = {
      type: 'transformers-translate',
      text,
      tgt_lang: target.value,
      src_lang: source.value,
      index,
    }
    worker.postMessage(request)
  }

  function onError(error: string) {
    console.error('Translation failed', error)

    // Next time, start with a new worker: this one may have run out of memory
    worker?.terminate()
    worker = null

    const logsStore = useLogsStore()
    pending.forEach(index => logsStore.logs[index].translate = false)
    pending.clear()
    logsStore.loading_result = false
    download.value = -1
    useDefaultStore().show_snackbar('error', i18n.t('snackbar.translation_failed'))
  }

  function onMessageReceived(data: any) {
    const logsStore = useLogsStore()
    switch (data.status) {
      case 'progress_total': // all the files together, unlike 'progress'
        download.value = data.progress
        break
      case 'ready':
        download.value = -1
        break
      case 'update':
        logsStore.logs[data.index].translation = data.output
        logsStore.loading_result = true
        break
      case 'complete': {
        pending.delete(data.index)
        const { on_submit } = useSpeechStore()

        logsStore.logs[data.index].translation = data.output[0].translation_text
        logsStore.loading_result = false
        logsStore.logs[data.index].isTranslationFinal = true

        on_submit(logsStore.logs[data.index], data.index)
        break
      }
      case 'error':
        onError(data.error)
        break
    }
  }

  return {
    enabled,
    type,
    source,
    target,
    download,
    show_original,
    translate,
  }
})
