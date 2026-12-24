import type { TranslationPipeline } from '@huggingface/transformers'
import { env, pipeline, TextStreamer } from '@huggingface/transformers'

export interface TranslationRequest {
  type: 'transformers-translate'
  text: string
  src_lang: string
  tgt_lang: string
  index: number
}

const MODEL = 'Xenova/nllb-200-distilled-600M'

// Skip local model check
env.allowLocalModels = false

let translator: Promise<TranslationPipeline> | null = null
let queue: Promise<void> = Promise.resolve()

function get_translator() {
  // No WebGPU: creating the session runs out of memory ("std::bad_alloc"), even with the smaller
  // fp16 and q4f16 formats (the default for WebGPU, fp32, is a 3.5 GB download)
  translator ??= pipeline('translation', MODEL, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: progress => self.postMessage(progress),
  })
  return translator
}

async function handle(request: TranslationRequest) {
  const { index } = request
  try {
    const translate = await get_translator()

    // Partial outputs. transformers.js v4 silently ignores the callback_function option of v2
    let partial = ''
    const streamer = new TextStreamer(translate.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (text: string) => {
        partial += text
        self.postMessage({ status: 'update', output: partial, index })
      },
    })

    const output = await translate(request.text, {
      src_lang: request.src_lang,
      tgt_lang: request.tgt_lang,
      streamer,
    } as any)
    self.postMessage({ status: 'complete', output, index })
  }
  catch (error) {
    self.postMessage({ status: 'error', error: String(error), index })
  }
}

self.onmessage = (event: MessageEvent<TranslationRequest>) => {
  // One at a time: a model session cannot run two requests at once
  if (event.data.type === 'transformers-translate')
    queue = queue.then(() => handle(event.data))
}
