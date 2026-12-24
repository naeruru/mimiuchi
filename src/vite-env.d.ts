/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent
  export default component
}

interface Window {
  // expose in the `electron/preload/index.ts`
  ipcRenderer: Pick<import('electron').IpcRenderer, 'on' | 'off' | 'send' | 'invoke'> & {
    removeListener: (channel: string) => void
  }
  // Not in the TypeScript DOM library
  SpeechRecognition?: new () => any
  webkitSpeechRecognition?: new () => any
}

declare const __APP_NAME__: string
declare const __APP_VERSION__: string
