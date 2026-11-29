import type { PipelineType, TranslationPipeline as XenovaTranslationPipeline } from '@huggingface/transformers'
import { env, pipeline, TextStreamer } from '@huggingface/transformers'

// Skip local model check
env.allowLocalModels = false

class TranslationPipeline {
  static task: PipelineType = 'translation'
  static model = 'Xenova/nllb-200-distilled-600M'
  static instance: Promise<XenovaTranslationPipeline> | null = null

  static async getInstance(progress_callback?: (progress: any) => void): Promise<XenovaTranslationPipeline> {
    if (this.instance === null) {
      this.instance = pipeline(this.task, this.model, { progress_callback, device: 'webgpu' })
        .catch(() => pipeline(this.task, this.model, { progress_callback, device: 'wasm' })) as Promise<XenovaTranslationPipeline>
    }

    return this.instance
  }
}

self.onmessage = async (event) => {
  if (event.data.type === 'transformers-translate') {
    try {
      const translator = await TranslationPipeline.getInstance((progress) => {
        self.postMessage(progress)
      })

      // transformers.js v4 : la sortie progressive passe par un TextStreamer
      // (l'option callback_function directe de la v2 est ignorée en silence)
      let partial = ''
      const streamer = new TextStreamer(translator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => {
          partial += text
          self.postMessage({
            status: 'update',
            output: partial,
            index: event.data.index,
          })
        },
      })

      const output = await translator(event.data.text, {
        tgt_lang: event.data.tgt_lang,
        src_lang: event.data.src_lang,
        streamer,
      } as any)

      self.postMessage({
        status: 'complete',
        output,
        index: event.data.index,
      })
    }
    catch {
      TranslationPipeline.instance = null
      self.postMessage({ status: 'error', index: event.data.index })
    }
  }
}
