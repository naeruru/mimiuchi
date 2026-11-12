# TODO — Code review `feature/transformers-v3`

## Critique

- [x] **Race condition dans `translation.worker.ts` — singleton cassé** fait `c4c89f1`
  `src/workers/translation.worker.ts:15`
  `getInstance()` assigne le résultat résolu (`await pipeline(...)`) au lieu de la Promise. Pendant le chargement du modèle, `this.instance` reste `null` : un deuxième message déclencherait un second téléchargement en parallèle.
  **Fix :** assigner la Promise directement (sans `await`), comme dans l'ancien worker Electron.

- [x] **WebGPU sans fallback WASM — confirmé par rapport de bug** fait `4bec6d3`
  `src/workers/translation.worker.ts:16`
  `device: 'webgpu'` est codé en dur sans fallback. Confirmé en échec sur Mac M3/Chrome 135 et RTX 4080/Chrome 138 : le modèle `Xenova/nllb-200-distilled-600M` ne semble pas avoir de poids WebGPU compatibles avec transformers.js v3. La traduction est complètement cassée dans tous les cas WebGPU.
  **Fix :** attraper l'exception de `pipeline()` et relancer sans `device` (fallback WASM, comportement de la v2.x).

- [x] **Pas de gestion d'erreur dans le worker** fait `03e497c`
  `src/workers/translation.worker.ts:27`
  `self.onmessage` est `async` sans `try/catch`. Une exception silencieuse laisse `logsStore.logs[i].translate` bloqué à `true` pour toujours (entrée de log coincée en état "traduction en cours").

- [x] **Barre de progression absente — confirmé par rapport de bug** fait `b6363b8`
  `src/stores/translation.ts:40`
  Le filtre `data.file === 'onnx/encoder_model_quantized.onnx'` correspond uniquement aux fichiers téléchargés en mode WASM. Avec WebGPU, transformers.js v3 télécharge des fichiers différents (fp16/fp32), donc les messages de progression arrivent du worker mais sont silencieusement ignorés. Le téléchargement est visible dans l'onglet réseau mais pas dans l'UI.
  **Fix :** supprimer le filtre sur le nom de fichier et tracker la progression pour tous les fichiers.

## Modéré

- [x] **Migration incomplète des ports des triggers OSC** fait `788a1e0`
  `src/migration/migrate_to_v0.5.0.ts:30`
  La migration corrige `state.port` (port global OSC) mais pas les ports des triggers individuels (`state.profiles[x].triggers[y].port`). L'interface `Trigger` est passée de `port: string` à `port: number` — les triggers existants gardent leurs ports en string après migration.

- [x] **Code mort : listener IPC `transformers-translate-render` dans `Footer.vue`** fait `12b36ed`
  `src/components/Footer.vue:237`
  La migration vers le Web Worker a supprimé le relais IPC dans Electron main, mais le listener côté renderer est toujours enregistré (et jamais déclenché). À nettoyer pour éviter toute confusion future.

- [x] **Valeur de fallback invalide dans la migration OSC** fait `788a1e0`
  `src/migration/migrate_to_v0.5.0.ts:34`
  Si `parseInt(state.port)` échoue (ex. valeur corrompue), le port est mis à `0`. Le port `0` est invalide pour OSC (plage valide : 1–65535). Le fallback devrait être `9000` (valeur par défaut du store).

- [x] **TTS joue deux fois quand la traduction est activée** fait `ad19455`
  `src/stores/speech.ts:329`
  Ajout de `&& !log.isTranslationFinal` dans la condition de `speak()`.

- [x] **Le catch TikTok TTS rejette la même requête échouée** fait `ad19455`
  `src/stores/speech.ts:224`
  Le `catch` fait maintenant un `break` pour sortir du switch proprement.

- [x] **`reloadEvents` appelé à chaque re-render** fait `4c6eea4`
  `src/components/Footer.vue:259`
  `onUpdated` se déclenche sur chaque changement réactif. `reloadEvents` retire et ré-enregistre le listener IPC `receive-text-event` à chaque render. Déplacé dans `onMounted`, `reloadEvents` supprimé.

- [x] **`websocket-connect` IPC retiré mais jamais ré-enregistré** fait `4c6eea4`
  `src/components/Footer.vue:363`
  `removeListener('websocket-connect')` supprimé (listener jamais enregistré).

- [x] **Race condition dans la file de texte Electron** fait `63062ae`
  `electron/main/index.ts:216`
  Flag `queue_running` + callback `onDone` dans `empty_queue` pour empêcher les instances concurrentes.

- [x] **`emit_osc` ouvre un socket UDP sans jamais le fermer** fait `bfbab61`
  `electron/main/modules/osc.ts:13`
  `emit_osc` rendue `async`, `send()` et `close()` awaités.

- [x] **`stt.type` stocké en objet mais `v-select` émet une string — bug latent** fait `bfbab61`
  `src/stores/speech.ts:30`, `src/pages/settings/STT.vue:7`
  `stt_init.type` simplifié en string `'webspeech'`, template corrigé en `=== 'webspeech'`.

- [x] **`document.getElementById` dans un store Pinia** fait `768c1e2`
  `src/stores/speech.ts:290`
  DOM access supprimé du store. `watch` sur `logsStore.logs` ajouté dans `Home.vue` avec `nextTick`.

## Mineur

- [x] **Port du trigger OSC initialisé à `NaN`** fait `bd39328`
  `src/components/settings/osctriggers/dialogs/Trigger.vue:274`
  `new_trigger.value.port` est initialisé à `NaN`. Si l'utilisateur valide sans toucher au champ, `NaN` est sauvegardé dans le store.
  **Fix :** initialiser à `9000` (valeur par défaut cohérente avec le store global).

- [x] **`SpeechRecognitionResultList.at()` non disponible** fait `c6af5e8`
  `src/modules/speech/WebSpeech.ts:82`
  `event.results` est array-like mais n'hérite pas de `Array.prototype` — `.at(-1)` lève une TypeError.
  **Fix :** remplacer par `event.results[event.results.length - 1]`.

- [x] **API Vuetify `theme.global.name.value` dépréciée** fait `165866d`
  `src/pages/Home.vue:77`, `src/pages/settings/Appearance.vue:278`
  **Fix :** remplacer par `theme.change(name)`.

- [~] **Warning Vue Router `next()` dans les guards de navigation**
  Provient de Vuetify 3 en interne (guards enregistrés avec l'ancienne API callback). Non actionnable avant Vuetify 4.

- [x] **`logs.at(-1).pause` capturé tardivement dans un `setTimeout`** fait `ad19455`
  `src/stores/speech.ts:312`
  L'index `i` est maintenant passé en argument au `setTimeout` pour être capturé au moment de l'appel.

- [~] **`v-html` dans la snackbar — potentiel XSS**
  `src/components/Footer.vue:10`
  `snackbar.desc` est rendu via `v-html`. Toutes les sources sont locales (i18n + config utilisateur) — risque réel quasi nul. Fix nécessite une refacto de la snackbar pour supporter des slots.

- [x] **`createObjectURL` non révoqué dans `exportLogs`** fait `c6b0caf`
  `src/stores/logs.ts:25`
  `URL.revokeObjectURL()` ajouté après le clic.

- [x] **`stt_Settings` dans `settings.ts` — code mort** fait `c6b0caf`
  `src/stores/settings.ts:12`
  Supprimé.

- [x] **`toggle_broadcast` se référence lui-même via `useConnectionsStore()`** fait `c6b0caf`
  `src/stores/connections.ts:346`
  Remplacé par les variables du closure directement accessibles.

- [x] **`language_choice` ref morte dans `STT.vue`** fait `c6b0caf`
  `src/pages/settings/STT.vue:157`
  Ref, watcher et initialisation dans `onMounted` supprimés.

- [x] **JSON construit manuellement avec template literals** fait `c6b0caf`
  `src/stores/speech.ts:373`, `377`, `384`
  Remplacé par `JSON.stringify({ type: 'text', data: log })`.

## Dépendances majeures à mettre à jour

- [x] **`@mdi/font` 5 → 7** fait `69b4f7e` — toutes les icônes vérifiées, aucune suppression
- [x] **`node-osc` 9 → 11** fait `597db38` — API compatible, `@types/node-osc` supprimé (types inclus)
- [x] **`electron-store` 10 → 11** fait `db0454d` — API compatible, pas de changement de code
- [x] **`electron` 37 → 41** fait `3733ec2` — IPC, WebSocket server, electron-store persistance testés
- [ ] **`vite` 7 → 8** — attendre que la version soit plus mature avant de migrer
- [ ] **`vuetify` 3 → 4** — migration dédiée, changements d'API et CSS significatifs

## À documenter

- [~] **Breaking change : suppression de `mode: 'no-cors'` dans `webhook.ts`**
  `src/helpers/webhook.ts`
  Les webhooks vers des serveurs sans CORS configuré vont maintenant lever une erreur au lieu de fonctionner silencieusement. Intentionnel — pas de documentation prévue.
