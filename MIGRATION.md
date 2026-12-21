# Migración desde EcoNekoWeb

Este archivo registra hasta qué versión de **EcoNekoWeb** (React + Vite) está migrada la app.
Al migrar nuevos cambios de la web, revisa los commits posteriores a la última entrada y agrega una nueva.

| Fecha | Versión de la web | Qué se migró |
|---|---|---|
| 2026-11-12 | `a5c19f4` (Update: chatbot) | Migración inicial: auth, dashboard, egresos, tarjetas y chat NekoAI |
| 2026-11-12 | `a5c19f4` + cambios "Navbar común, dashboard rediseñado, tarjetas agrupadas por tipo y sección de Ingresos" (aún sin commit en el repo web al momento de migrar) | Pestaña Ingresos, dashboard con métricas arriba y franja de liquidez compacta, tarjetas agrupadas por tipo de cuenta, encabezados de página con sus propias acciones |
| 2026-11-29 | EcoNekoWeb con NekoAI por voz (etapa 6) | **Fase 1:** llamada de voz con NekoAI (Gemini Live vía la API), widget de Android, atajo del ícono, botón flotante de llamada y tarjeta en el inicio, bandeja de borradores básica (confirmar / descartar) |
| 2026-12-05 | `b07bb2b` — MVP | **Fase 2b:** Egresos rediseñados (por categoría, movimientos por día, cuotas y suscripciones, editar/eliminar movimientos, detectar suscripciones), Ingresos al día (cambios de monto programados, editar ingresos), Inicio con gráficos |
| 2026-12-04 | `b07bb2b` (Update: cuadrador y suscripciones) — MVP | **Fase 2a:** capa compartida al día (servicios, tipos, lib, hooks), NekoAI con conversaciones del servidor e historial, documentos adjuntos, borradores con todos sus editores y "Confirmar todo", bandeja con documentos que esperan respuesta, créditos de NekoAI (barra y límites en la llamada), consentimiento en el registro |
| 2026-12-10 | `9d142ac` (Update: liquidez extendida) + notas de voz (aún sin commit en el repo web al momento de migrar) | **Fase 3:** EcoNeko v2 (el saldo del banco manda: guía de gasto, "Actualizar saldo", "Ya pagué", compromisos, cierre de período y revisión semanal, ahorro, ingresos principal/variable) y notas de voz en el chat |
| 2026-12-17 | Rediseño de Cuentas + datos de transferencia por NekoAI (aún sin commit en el repo web al momento de migrar) | Cuentas con la tarjeta real o el logo del banco, hoja de detalle, editar tarjetas con su diseño, estados de cuenta "a mano", borrador de datos de transferencia y copia solo con los datos |
| 2026-12-18 | `0d1f00a` (Update: créditos de IA visibles de forma progresiva) + navbar con Rutina y periodicidad de la revisión (aún sin commit en el repo web al momento de migrar) | Inicio con tarjetas por estado (`a21aadf`, `ff4d4f6`, `fd38c11`, `3a4b685`), precios y límites desde `GET /Plans/catalog` (`63dcab3`), créditos visibles de a poco (`0d1f00a`), Rutina en Mi cuenta y revisión semanal / cada 2 semanas / mensual / sin recordatorio |
| 2026-12-18 | Uso de NekoAI, plan Gratis con cupos, llamada que se cobra por segundo y rediseño de Planes (aún sin commit en el repo web al momento de migrar) | Página Uso de NekoAI con gráficos, cupos por acción del plan Gratis (mensajes al día, documentos y llamada a la semana, semana de bienvenida), cierre de la llamada por el plan, Planes con tarjetas iguales, franja "Todos los planes incluyen", tabla con color por plan y Premium en dorado |
| 2026-12-21 | Rediseño del inicio (aún sin commit en el repo web al momento de migrar) | Una sola tarjeta "Te quedan" + "Cuando llegue tu sueldo", cuotas más claras, cuentas por revisar en la campanita, gráficos en una tarjeta con pestañas y botón de ayuda de Neko en cada sección |
| 2026-12-21 | Asistente flotante de la web (`NekoFloatingAssistant`, `NekoMascotContext`, `useNekoTipsEngine`) | Neko flotante abajo a la derecha con poses, globo, punto de avisos y consejos; al tocarlo sin nada pendiente ofrece chat, nota de voz o llamada (reemplaza el botón de llamar). La ayuda de cada sección y "Revisa tus cuentas" los dice él |

## Equivalencias principales

- `src/pages/*Page.tsx` (web) → `src/screens/*Screen.tsx` (app)
- `components/layout/AppLayout.tsx` (navbar web) → barra de pestañas en `app/(app)/_layout.tsx`
- `components/layout/PageHeader.tsx` → `src/components/ui/PageHeader.tsx`
- `src/services`, `src/lib`, `src/types`, `src/hooks` → casi idénticos en ambos proyectos, con estas diferencias:
  - `window.dispatchEvent` / `addEventListener` → `emitAppEvent` / `onAppEvent` de `src/lib/events.ts` (mismos nombres de evento)
  - `new URLSearchParams({...})` → `buildQuery({...})` de `src/lib/query.ts`
  - `toLocaleDateString('en-CA')` → `toISODate()` / `todayISO()` de `src/lib/dates.ts`
  - `File` → `PickedFile` (`{ uri, name, mimeType, size }`) y `appendFile()` en `src/lib/apiClient.ts`
  - `localStorage` → AsyncStorage (`src/lib/storage.ts`, todo asíncrono)
- `Account` / `CardItem` (en la web viven en `pages/CardsPage.tsx`) y `DashboardHomeData` → `src/types/finance.ts`
- `components/ui/Modal.tsx` (`Modal`, `Field`, `SubmitButton`) → `ModalSheet`, `Field` (`ui/form.tsx`) y `DarkButton`
- `<select>` → `Select`, `<input type="date">` → `DateField`, `<input type="number">` → `NumericValueInput` (admite negativos y vacío)
- Tablas de los editores (estados de cuenta, cartolas, cheques) → una tarjeta por fila
- Panel flotante de NekoAI → pestaña NekoAI (`openPanel()` navega a `/asistente`)

## Llamada con NekoAI y accesos rápidos (fase 1, 2026-11-29)

La llamada, el widget y el atajo usan código nativo: **ya no funcionan en Expo Go**. Se usa un development build.

### Primera vez

```bash
npm install
npx expo install --fix          # alinea las versiones con el SDK de Expo
npm install -g eas-cli && eas login
eas build:configure             # solo la primera vez: vincula el proyecto a tu cuenta de Expo
npm run build:dev               # = eas build --profile development --platform android
```

EAS entrega un enlace al APK: instálalo en el teléfono. Después se trabaja igual que antes:
`npx expo start` y la app recarga el JS sola. Solo hay que volver a compilar cuando cambian
dependencias nativas o `app.json`.

`EXPO_PUBLIC_API_ECONEKOAPI_BASE_URL` debe ser la URL **https** de la API (ej. la de Cloud Run QA).
La llamada usa `wss://` sobre esa misma URL. Con la API local por IP y certificado autofirmado, el
WebSocket no conecta.

### Qué hay

| Pieza | Archivos |
|---|---|
| Ruta `econeko://llamar` (pantalla completa) | `app/llamar.tsx`, `src/screens/VoiceCallScreen.tsx` |
| Audio PCM 16 kHz / 24 kHz | `src/lib/voice/audio.ts` (react-native-audio-api) |
| Estado de la llamada | `src/hooks/useVoiceCall.ts` (port de la web) |
| WebSocket con Bearer | `src/services/voiceService.ts` |
| Botón flotante en todas las pestañas | `src/components/neko/CallNeko.tsx` → `CallNekoFab` |
| Tarjeta "¿Compraste algo?" en el inicio | `CallNekoCard` en el mismo archivo |
| Widget del escritorio | `src/widget/*`, `index.js` (registra el handler), plugin en `app.json` |
| Atajo al mantener el ícono | `app/_layout.tsx` (expo-quick-actions) |
| Bandeja y tarjeta rápida de borradores | `src/components/ai/DraftsInbox.tsx`, `DraftQuickCard.tsx`, `src/services/aiDraftsService.ts` |

Diferencia con la web: en el teléfono, mientras NekoAI habla no se envía el micrófono, para que no
se interrumpa con su propio eco. Para cortarlo, se toca el gato.

**Requiere** la API con el cambio de `AiVoiceController` que acepta el `Origin` que manda Android.

## Fase 2a (2026-12-04): NekoAI completo

Solo cambia JavaScript: **no hace falta un build nuevo de EAS**, basta `npx expo start`.

| Pieza | Archivos |
|---|---|
| Bus de eventos (reemplaza los eventos de `window`) | `src/lib/events.ts` |
| Créditos: aviso automático tras chat/documentos, `requestForm`, `isCreditsExhausted` | `src/lib/apiClient.ts` |
| Plan, créditos y chat (solo con sesión) | `src/context/PlanContext.tsx`, `CreditsContext.tsx`, `NekoChatContext.tsx`, `app/(app)/_layout.tsx` |
| Pantalla NekoAI: historial lateral, conversación, cuadro de texto, bienvenida | `src/screens/ChatScreen.tsx`, `src/components/neko/*` |
| Adjuntar documentos (PDF, fotos, CSV, Excel; hasta 3) | `NekoChatContext.pickFiles` con expo-document-picker |
| Tarjeta de borrador + editores | `src/components/ai/DraftCard.tsx`, `draftDisplay.ts`, `DraftEditorModal`, `DocumentDraftEditor`, `CommitmentDraftEditor`, `ChequesDraftEditor`, `IncomeDraftEditor`, `ChangeDocumentAccountModal` |
| Confirmar todo | `src/components/ai/ConfirmAllDrafts.tsx` |
| Bandeja: borradores + documentos con preguntas, retoma documentos a medias | `src/components/ai/DraftsInbox.tsx`, `DocumentQuestionCard.tsx` |
| Barra de créditos de hoy | `src/components/credits/CreditsBar.tsx` |
| Consentimiento en el registro (los documentos legales se abren en econeko.cl) | `src/components/legal/ConsentCheckboxes.tsx`, `RegisterScreen.tsx` |
| Llamada: aviso de créditos, borradores editables al cortar, la conversación aparece en el historial | `useVoiceCall.ts`, `VoiceCallScreen.tsx` |

## Fase 2b (2026-12-05): Egresos, Ingresos e Inicio

Solo JavaScript (react-native-svg ya venía con la app): **no hace falta un build nuevo de EAS**.

| Pieza | Archivos |
|---|---|
| Egresos: pestañas Categorías / Movimientos / Fijos (`/egresos?vista=fijos`), selector de mes, resumen del mes | `src/screens/ExpensesScreen.tsx`, `components/expenses/MonthSelector`, `MonthSummaryCards` |
| Gastos del mes por categoría (barra + leyenda que filtra) o por día; filtros y búsqueda | `AllExpensesView`, `CategoryBreakdown`, `CategoryGroupCard`, `TransactionsByDay`, `TransactionRow`, `filterControls` |
| Cuotas y suscripciones con búsqueda/orden y "Detectar suscripciones" | `FixedExpensesView`, `ExpenseFilters`, `components/subscriptions/DetectSubscriptionsModal` |
| Nuevo gasto puntual (además de cuotas y suscripción), sugerencia de categoría por ML | `AddExpenseModal` |
| Editar o eliminar un movimiento tocándolo (egresos e ingresos) | `components/transactions/TransactionEditModal`, `TransactionActions` |
| Ingresos: frecuencia del ingreso fijo, cambios de monto programados, subir liquidación a NekoAI | `src/screens/IncomesScreen.tsx` |
| Inicio: gráficos de ingresos vs egresos, días en que más gastas y gasto por categoría (tocar una barra muestra el detalle) | `components/dashboard/charts/*` |
| Las pantallas se actualizan solas al confirmar borradores o editar movimientos | `DRAFTS_CHANGED_EVENT` / `TRANSACTIONS_CHANGED_EVENT` |

`CategoryStyle` (lib/expenseCategories) tiene un campo extra `iconColor`: en RN el color del ícono va como prop.

## Fase 2c (2026-12-05): Cuentas y Cheques

Solo JavaScript: **no hace falta un build nuevo de EAS**.

| Pieza | Archivos |
|---|---|
| Estados de cuenta: subir PDF, historial por cuenta, abrir/editar lo leído (movimientos y cuotas) y eliminar | `src/services/statementsService.ts` (ya en la versión de la web, con `pickStatementFile`), `components/statements/StatementsModal`, `StatementEditorModal` |
| Cuadrar mis cuentas: hallazgos por cuenta, borradores para corregir y "Confirmar todo" (también desde un crédito) | `components/reconciliation/ReconcileModal`, `components/loans/LoanCard` |
| Eliminar cuentas, tarjetas y créditos con la lista de consecuencias | `components/ui/ConfirmDeleteModal`, `components/cards/AccountCard`, `src/screens/CardsScreen.tsx` |
| Pagar tarjeta con la fecha de hoy al mediodía (evita que caiga en el día anterior por zona horaria) | `components/cards/PayCardModal` |
| Cheques: elegir la fecha real al cobrar/depositar/anular/protestar, "Cambiar fecha" y deshacer | `components/cheques/ChequeDateModal`, `src/screens/ChequesScreen.tsx` |
| Pantallas vacías con "Subir a NekoAI"; Cuentas y Cheques se actualizan al confirmar borradores | `NekoUploadHint`, `onAppEvents` |

Se quitó `components/cards/StatementModals.tsx`: los tipos de estados de cuenta viven en `statementsService`.
La detección de suscripciones quedó en la fase 2b (pestaña Fijos de Egresos).

## Fase 2d (2026-12-05): sesión larga, planes con Google Play, reportes y cuenta

Agrega dos módulos nativos (`expo-iap` y `@react-native-google-signin/google-signin`, con sus plugins en `app.json`):
**hay que hacer un build nuevo de EAS** (`npm install`, luego `npm run build:dev`) y la API con los cambios de
`CAMBIOS_APP_MOVIL.md` (sesión larga y Google Play). Variable nueva en `.env`: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

| Pieza | Archivos |
|---|---|
| Sesión de 60 días (desde el último uso): token de renovación en SecureStore, renovación antes de que venza el JWT o al recibir 401, y la petición se repite sola; la llamada de voz también usa un token vigente | `src/lib/apiClient.ts` (`refreshSession`, `getValidAccessToken`, cabecera `X-EcoNeko-Client`), `lib/storage.ts`, `AuthContext`, `voiceService` |
| Compras con Google Play Billing (todo lo de la librería está en un solo archivo) | `src/lib/playBilling.ts` |
| Plan: comprar, cambiar de plan (reemplazo en Play), registrar compras pendientes al abrir la app, administrar en Play Store | `src/context/PlanContext.tsx`, `services/planService.ts` |
| Pantalla de planes, tarjeta de plan y créditos de hoy en detalle | `screens/PlansScreen.tsx` (`/planes`), `components/plans/PlanCard`, `components/credits/CreditsDetailCard` |
| Reportes por correo: lista, crear/editar, pausar, enviar ahora, últimos envíos | `screens/ReportsScreen.tsx` (`/reportes`), `components/reports/*` |
| Mi cuenta: plan, reportes, documentos legales, cerrar sesión, eliminar cuenta | `screens/AccountScreen.tsx` (`/cuenta`) |
| Aviso de re-aceptación de Términos | `components/legal/ConsentGate.tsx` (en `app/(app)/_layout.tsx`) |
| Tip de NekoAI bajo el encabezado de cada pantalla (se cierra por pantalla) | `components/neko/NekoPageTip.tsx`, `nekoTips.ts` |
| Ingreso y registro con Google (con los checks de consentimiento si la cuenta es nueva) | `lib/googleSignIn.ts`, `hooks/useGoogleAuth.ts`, `components/auth/GoogleSignInButton`, `components/legal/GoogleConsentModal` |
| Primer ingreso → elegir plan (como la web) | `AuthContext.homeRoute`, `app/(auth)/_layout.tsx`, `RegisterScreen` |
| Inicio: botón del plan ("Mejorar") y Mi cuenta en vez de "Salir" | `screens/DashboardScreen.tsx` |

Planes, Reportes y Mi cuenta no están en la barra de pestañas (`href: null`); se llega desde Inicio y "Atrás"
vuelve a la pantalla anterior (`backBehavior="history"`).

### Reglas de pago en la app
- Se compra **solo con Google Play**. La app nunca abre Mercado Pago ni enlaza a pagar en la web.
- Un plan por usuario, administrado donde se compró: si el plan vigente es de Mercado Pago, la app no deja comprar
  (explica que primero hay que cancelarlo en econeko.cl); si es de Google Play, "Cancelar" abre las suscripciones de Play Store.
- Cambio de plan dentro de Google Play: reemplaza la suscripción (Play ajusta el cobro por el tiempo restante).
- La prueba gratis (oferta `prueba-7-dias`) solo se ofrece si EcoNeko dice que aún puede tenerla (y Google revisa su propia regla).
- Los precios que se muestran son los de Google Play (en la moneda del usuario); si no cargan, los del catálogo.

### Para probar las compras
1. Crear en la Play Console los productos de `CAMBIOS_APP_MOVIL.md` (ids exactos) y agregar tu cuenta en **Pruebas de licencias**.
2. Subir el build a la pista de **prueba interna** e instalarlo desde Play (los productos solo existen para una app subida).
3. En Expo Go o en un build sin el módulo, Planes muestra los precios del catálogo y avisa que la compra solo funciona en la app instalada desde Play.

### Ingreso con Google
En Google Cloud (mismo proyecto del client ID web) crear un client ID **Android** con el paquete
`com.thecatavila.econeko` y el SHA-1 de la firma de EAS (`eas credentials`) y, cuando esté en Play, también el
SHA-1 de "Firma de apps de Google Play". La app pide el ID token con el client ID **web**, que es el que ya
valida la API: no hay cambios en la API para esto. Sin `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` el botón no aparece.

### A revisar en el teléfono
- No se pudo instalar ni compilar aquí: el chequeo de tipos usa declaraciones simplificadas de las librerías.
  `playBilling.ts` está escrito para `expo-iap` 3.4 (claves `google`, `subscriptionOffers`, `offerTokenAndroid`)
  y tolera los nombres antiguos; si `npm install` trae otra versión mayor, revisar ese archivo.
- `lib/reportSchedule.ts`: `todayInChile` ya no depende del formato de "en-CA" (se arma con `formatToParts`).

## Fase 3 (2026-12-10): EcoNeko v2 y notas de voz

Solo JavaScript (las notas de voz reutilizan `react-native-audio-api`, que ya venía por la llamada):
**no hace falta un build nuevo de EAS**. La API tiene que tener las etapas v2 (`/Dashboard/guide`,
`/Dashboard/period-summary`, `/commitments`, `/habit/*`, snapshots y "Ya pagué" en `/Accounts`) y los cambios de
notas de voz (`POST /AiChat/ask-audio`, migración `NotasDeVoz`, `CAMBIOS_AUDIO.md`).

| Pieza | Archivos |
|---|---|
| Inicio: "Te quedan" y cuánto gastar al día, con "¿Por qué este número?"; primeros pasos; tips de NekoAI; resumen del período (ganaste, gastaste y en qué) | `components/guide/SpendingGuideHome`, `PeriodSummaryCard`, `components/habit/OnboardingCard`, `NekoTipsPanel`, `services/guideService.ts`, `habitService.ts` |
| Cuentas: "Actualizar saldo" (escribirlo o subir la cartola), "Ya pagué", frescura del saldo, monto a pagar, compras sin facturar y cuotas del próximo estado; cuentas de ahorro | `components/guide/UpdateBalanceModal`, `PayCardModal`, `FreshnessBadge`, `components/cards/*`, `habit/BankGuideModal` |
| Compromisos (reemplaza a Cheques en la barra; Cheques sigue en `/cheques`) | `screens/CommitmentsScreen.tsx` (`/compromisos`), `components/commitments/*`, `services/commitmentsService.ts` |
| Cierre de período y revisión semanal | `screens/PeriodCloseScreen.tsx` (`/cierre`), `WeeklyReviewScreen.tsx` (`/revision`) |
| Egresos solo Categorías / Movimientos (`?vista=fijos` redirige); cuotas y suscripciones viven en Compromisos | `screens/ExpensesScreen.tsx`, `AddExpenseModal` |
| Ingresos principal o variable | `screens/IncomesScreen.tsx` |
| Borradores nuevos (`balanceSnapshot`, `commitmentPaid`), cartolas con transferencias propias y confirmar ingreso, borrador incompleto cuando falta la cuenta | `components/ai/draftDisplay.ts`, `DocumentDraftEditor`, `DraftEditorModal` |
| Notas de voz: el botón de enviar es un micrófono con el cuadro vacío; barra de grabación (descartar, tiempo, nivel, máx. 30 s); burbuja con lo que se entendió y "Reintentar" | `hooks/useVoiceNoteRecorder.ts`, `lib/voice/voiceNote.ts`, `components/neko/NekoComposer`, `NekoConversation`, `NekoChatContext.sendVoiceNote` |

Se quitaron (ya no existen en la web): el cuadrador (`ReconcileModal`, `reconciliationService`), gastos fijos
(`FixedExpensesView`, `fixedExpensesService`, `useFixedExpenses`, `expenseCalculations`) y el inicio antiguo
(`DashboardHome`).

### Notas de voz en el teléfono
- Se graba con el mismo micrófono de la llamada (`MicrophoneStream`): ya entrega PCM 16 kHz mono, así que solo se le
  pone la cabecera WAV. 30 s pesan ~0,96 MB (la API acepta hasta 1,5 MB).
- El envío es un multipart armado a mano (`buildMultipartBody` + `request(..., { rawBody })`): el `FormData` de RN solo
  acepta archivos por uri y así no hay que escribir el audio en el teléfono. El audio no se guarda en ninguna parte.
- `lib/voice/audio.ts` se carga recién al tocar el micrófono: en Expo Go el chat funciona y la nota de voz avisa que
  necesita la app instalada.

## Widget "Nota de voz" (2026-12-10, solo Android)

Agrega una pantalla nativa (`plugins/withVoiceNoteActivity.js`) y `expo-notifications`:
**hay que hacer un build nuevo de EAS** (`npm install`, luego `npm run build:dev`). No requiere cambios en la API
(usa `POST /AiChat/ask-audio` de las notas de voz).

| Pieza | Archivos |
|---|---|
| Widget 1×1 (con texto desde 2×2): un toque abre la tarjeta, sin entrar a la app | `src/widget/NekoVoiceNoteWidget.tsx`, `widgetTaskHandler.tsx`, `app.json` (widget `NekoVoiceNote`), `assets/widget/neko-voice-preview.png` |
| Pantalla transparente encima del escritorio (`econeko-nota://grabar`, no exportada) | `plugins/withVoiceNoteActivity.js` (genera `VoiceNoteActivity.kt`, su tema y el manifest) |
| Tarjeta: graba al abrirse, descartar / tocar fuera / Atrás la cierran, sin sesión ofrece abrir la app | `src/widget/voiceNote/VoiceNoteWindow.tsx` (componente `NekoVoiceNote`, registrado en `index.js`), `components/neko/VoiceRecordingBar.tsx` (la misma barra del chat) |
| Envío por detrás y aviso con notificación; las notas del mismo día van a una conversación | `src/widget/voiceNote/sendWidgetVoiceNote.ts` |
| Notificaciones (canal "Notas de voz"), permiso, tocar → bandeja / chat / grabar de nuevo | `src/lib/notifications.ts`, `NotificationRouter` en `app/(app)/_layout.tsx`, `openDraftsInbox` (ahora espera a que la bandeja se monte) |

Los borradores **no se confirman** desde el widget: quedan en la bandeja, como todo lo que propone NekoAI.

### Para tener en cuenta
- La tarjeta se cierra apenas se envía y la respuesta llega por notificación. Mientras se envía corre un servicio
  en primer plano (ver "Arreglo: la nota de voz del widget avisaba error" más abajo).
- Sin permiso de notificaciones, el resultado se avisa con un mensaje corto (Toast).
- En un build de desarrollo (expo-dev-client), abre primero la app conectada a Metro y después usa el widget:
  la tarjeta usa el mismo JavaScript que la app.

### Arreglo: la nota de voz del widget avisaba error aunque creaba el borrador (2026-12-20)

**Síntoma:** después de cada nota de voz del widget llegaba "No se pudo enviar tu nota de voz · No se pudo conectar
con el servidor", pero el borrador igual aparecía en la bandeja (y "Toca para grabarla de nuevo" lo duplicaba y
volvía a cobrar).

**Causa:** desde Android 15 el sistema le corta la red a una app ~5 s después de pasar a segundo plano, salvo que
tenga un servicio en primer plano o use WorkManager. La tarjeta se cierra apenas se graba: la subida alcanzaba a
llegar a la API (que transcribía, creaba el borrador y cobraba), pero la respuesta llega 15-25 s después y para
entonces el `fetch` ya fallaba. La API no tenía nada que arreglar.

**Arreglo:** módulo local `modules/voice-note-keep-alive` (Expo Modules, se enlaza solo). Durante el envío corre un
servicio en primer plano tipo `shortService` (hasta ~3 min, sin permisos nuevos) con una notificación silenciosa
"Enviando tu nota de voz…" que se quita al llegar la respuesta. Parte en `sendWidgetVoiceNote` antes del primer
`await`, con la tarjeta todavía visible (Android no deja partirlo desde segundo plano).

Además, si el envío falla sin respuesta del servidor (status 0), el aviso ya no dice "grábala de nuevo": dice que
revises la bandeja, porque NekoAI puede haberla anotado igual, y tocarlo abre la bandeja.

| Pieza | Archivos |
|---|---|
| Servicio en primer plano + módulo para encenderlo/apagarlo desde JS | `modules/voice-note-keep-alive/` (`VoiceNoteSendService.kt`, `VoiceNoteKeepAliveModule.kt`, `AndroidManifest.xml`, `index.ts`) |
| Encender durante el envío, apagar al terminar; aviso de status 0 | `src/widget/voiceNote/sendWidgetVoiceNote.ts` |

Código nativo nuevo: **hay que hacer un build nuevo de EAS** (`npm run build:dev`). En un build anterior el módulo no
existe y el envío sigue como antes (sin el servicio).

## Widgets "Te quedan hoy" y "NekoAI" (2026-12-10, solo Android)

Cambia la configuración de widgets en `app.json`: **hay que hacer un build nuevo de EAS**. No requiere cambios en la API.
El widget de llamada de prueba (`NekoCall`) se reemplazó por "NekoAI": si quedó puesto en el escritorio, hay que
quitarlo y agregar el nuevo.

| Widget | Qué muestra | Archivos |
|---|---|---|
| **Te quedan hoy** (`NekoGuide`, 3×2 por defecto) | Lo mismo que la tarjeta oscura del inicio: cuánto te queda, el máximo al día y cuándo llega el sueldo. En rojo, "Evita gastos no esenciales". Aviso si un saldo está viejo (abre Tarjetas). Ojo para ocultar los montos y ↻ para actualizar. Desde 4 columnas suma "Anotar" (nota de voz). Tamaños: 2×1, 3×2, 4×2 | `src/widget/guide/NekoGuideWidget.tsx`, `guideWidgetData.ts`, `updateGuideWidget.tsx` |
| **NekoAI** (`NekoAssistant`, 4×1 por defecto) | Avatar de NekoAI + "Nota de voz" y "Llamar". Angosto: solo los dos botones. 2×2: dos botones con nombre. Tocar el resto abre el chat | `src/widget/NekoAssistantWidget.tsx` |

Piezas compartidas en `src/widget/ui.tsx`: colores de `theme.ts`, íconos de lucide en SVG, el avatar con el anillo
tricolor y la rayita de marca.

### Cómo se actualiza "Te quedan hoy"
- La app lo redibuja cada vez que obtiene la guía (`getSpendingGuide` → `syncGuideWidget`): al abrir el inicio,
  después de confirmar algo, etc.
- Por detrás: Android lo pide cada 30 minutos (`updatePeriodMillis`) y con ↻. El handler (`widgetTaskHandler`) muestra
  primero lo guardado y después pide la guía a la API con la sesión guardada.
- Sin conexión muestra lo último que se supo ("Sin conexión · datos de las 10:24"). Al cerrar sesión deja de mostrar
  montos y ofrece iniciar sesión.

## Logo nuevo, ilustraciones y datos de transferencia (2026-12-10)

Cambia el ícono de la app (`app.json`): **hay que hacer un build nuevo de EAS** para ver el ícono nuevo. Lo demás
es solo JavaScript. La API tiene que tener los datos de transferencia (`/transfer-info`, cifrado con
`Encryption__Keys__v1` y la migración que agrega `AccountTransferInfos` y `AiMessages.UiCardsJson`).

| Pieza | Archivos |
|---|---|
| Ícono de la app (Neko en la billetera) y adaptive icon de Android sobre blanco | `app.json`, `assets/brand/icon.png`, `assets/brand/adaptive-icon.png` |
| Logo en login y registro; Neko saludando sobre la tarjeta del login | `components/auth/AuthLayout` (`showHero`), `screens/auth/LoginScreen` |
| Cara de Neko en vez del gato de lucide: avatar del chat, tip de cada pantalla, botón y tarjeta de llamar, la llamada y su resumen, y el widget NekoAI / Te quedan hoy | `components/brand/Brand.tsx` (`EcoNekoLogo`, `NekoFace`, `NekoIllustration`), `NekoAvatar`, `NekoPageTip`, `CallNeko`, `VoiceCallScreen`, `widget/ui.tsx` (`assets/brand/neko-avatar-ring.png`) |
| Ilustraciones: bienvenida del chat (escuchando un audio), bandeja sin borradores y fin de llamada con todo revisado (pulgar arriba), estados de cuenta vacíos (leyendo una cartola) | `assets/illustrations/*`, `NekoWelcome`, `DraftsInbox`, `VoiceCallScreen`, `StatementsModal` |
| Datos de transferencia: "Mis datos de transferencia" en Cuentas y botón ✈ en cada cuenta corriente, vista/prepago o de ahorro. Copiar cada dato, "Copiar todo" y "Compartir" (menú del teléfono) | `components/transfer/TransferInfoModal`, `TransferInfoDetails`, `services/transferInfoService.ts`, `screens/CardsScreen`, `components/cards/AccountCard` (`onTransferInfo`) |
| NekoAI muestra los datos en pantalla sin que pasen por Gemini: la respuesta trae `cards` (solo ids de cuentas) y la app pide los datos a `/transfer-info` | `components/ai/AiUiCards`, `components/transfer/TransferInfoChatCard`, `chatService` (`AiUiCard`), `NekoChatContext`, `NekoConversation` |
| En la llamada: evento `cards`; se abre una hoja con los datos (sin cortar) y queda el botón "Ver tus datos de transferencia"; también salen en el resumen | `services/voiceService.ts`, `hooks/useVoiceCall.ts` (`cards`), `screens/VoiceCallScreen.tsx` |

### Para tener en cuenta
- El ícono de notificaciones (`assets/notifications/neko-notification.png`) tiene que ser una silueta blanca: no se
  cambió por el logo a color.

## Inicio más limpio, tarjeta cálida y Neko en todos lados (2026-12-14)

Hay que generar un **APK nuevo** (cambió el ícono de la app) y, al probar con `npx expo start`, partir con
`npx expo start -c` (se agregaron colores a `tailwind.config.js`).

| Pieza | Archivos |
|---|---|
| **Campanita de avisos** en el encabezado del inicio, con contador: borradores por confirmar, consejos de Neko (se pueden ocultar), revisión semanal, cierre del periodo y el tip de subir la cartola. Antes iban en fila sobre los números | `components/home/NotificationsBell.tsx` (nuevo), `components/neko/NekoPageTip.tsx` (`usePageTip`), se borró `components/habit/NekoTipsPanel.tsx` |
| Los números primero: "¿Compraste algo? Llamar a NekoAI" pasa al final del inicio, ya sin el aviso de borradores (está en la campanita) | `screens/DashboardScreen.tsx`, `components/neko/CallNeko.tsx` |
| **Botón flotante**: Neko grande con el anillo de marca y un teléfono verde chico en la esquina | `components/neko/CallNeko.tsx` (`CallNekoFab`) |
| **Tarjeta "Te quedan" sin negro**: degradé crema → lima de los widgets, Neko asomándose por arriba (saludando, o revisando la cuenta si estás en rojo), máximo diario sobre la moneda amarilla y el desglose en claro | `components/guide/SpendingGuideHome.tsx`, `components/brand/Brand.tsx` (`NekoPeek`) |
| **"Cuando llegue tu sueldo" destacado**: justo bajo "Te quedan", con su propio número grande en rojo, ámbar o verde | `components/guide/SpendingGuideHome.tsx` |
| Ese mismo dato en el widget "Te quedan hoy": "Con tu sueldo: -$14.667" al pie (2 filas) o en lugar de "Evita gastos extra" (1 fila y 2×2) | `widget/guide/guideWidgetData.ts` (`afterNextIncome`), `widget/guide/NekoGuideWidget.tsx` |
| Paleta de Neko en Tailwind (`neko-ink`, `neko-muted`, `neko-coin-soft`, `neko-line`…) y `warmCardGradient` | `tailwind.config.js`, `components/ui/theme.ts` |
| Montos negativos como `-$1.514.667` en toda la app (Intl de Android ponía `$-1.514.667`) | `lib/currency.ts` |
| **Ícono de la app** completo: el logo se achicó a la zona segura del ícono adaptativo (antes se cortaban las orejas y la billetera) | `assets/brand/adaptive-icon.png` |
| **Neko centrado en la llamada**: el avatar usa tamaños explícitos (con `className` el anillo quedaba más chico que la cara) | `screens/VoiceCallScreen.tsx` |

## Widgets: arreglo del dibujo y rediseño con Neko (2026-12-13)

Solo JavaScript y PNG: basta con un build nuevo de EAS para que el selector de widgets muestre las vistas previas
nuevas (`app.json` no cambia). Los widgets que ya están en el escritorio se redibujan solos en la próxima
actualización; para verlos al tiro, quitarlos y ponerlos de nuevo.

| Pieza | Archivos |
|---|---|
| **Bug**: los widgets usaban Fragments (`<>…</>`) y `react-native-android-widget` no los entiende: el árbol fallaba al armarse y el widget se quedaba con la última imagen que sí se pudo dibujar (la de un tamaño chico, estirada y cortada). Pasaba en "Te quedan hoy" grande, NekoAI de 1 fila con espacio y Nota de voz 2×2 | `widget/guide/NekoGuideWidget`, `widget/NekoAssistantWidget`, `widget/NekoVoiceNoteWidget` |
| **Bug**: el texto crecía con el tamaño de letra del sistema y se salía de la tarjeta ("Evita gastos extra" cortado). Ahora todo texto pasa por `Txt` (`allowFontScaling={false}`) y el monto usa el alto que queda | `widget/ui.tsx` (`Txt`) |
| Montos con signo bien puesto: `-$1.514.667` en vez de `$-1.514.667` (no depende de Intl del teléfono) | `widget/ui.tsx` (`money`) |
| Si un diseño igual falla, se dibuja una tarjeta "Abrir EcoNeko" en vez de dejar la imagen vieja | `widget/widgetTaskHandler.tsx` (`safeRender`) |
| Rediseño: tarjeta con el degradé crema → lima de la app y borde suave, tinta y manchas de Neko (naranjo `#F38C39`, negro `#3B4456`), máximo diario sobre la moneda amarilla, "Evita gastos extra" en el rojo del collar | `widget/ui.tsx` (`W`, `Card`) |
| Neko asomándose desde abajo: saludando (Te quedan hoy), revisando la cuenta (en rojo) y con la patita en la oreja (NekoAI y Nota de voz) | `assets/widget/neko-wave.png`, `neko-docs.png`, `neko-listen.png`, `widget/ui.tsx` (`Mascot`) |
| Cara de Neko sin recortes: cabeza completa (orejas incluidas), collar y moneda dentro del círculo, sobre crema. Cambia en toda la app (avatar de NekoAI, tips, llamada) y en el anillo de los widgets | `assets/brand/neko-face.png`, `assets/brand/neko-avatar-ring.png` |
| Vistas previas del selector de widgets con el diseño nuevo | `assets/widget/*-preview.png` |

### Tamaños que se probaron
- Te quedan hoy: 2×1, 3×1, 4×1, 2×2, 3×2, 4×2, 4×3 y 5×2; normal, en rojo, saldo viejo, sin conexión, montos ocultos,
  sin sesión y error.
- NekoAI: 2×1 (solo botones), 3×1 (avatar + texto), 4×1 (Neko + texto), 2×2, 3×2 y 4×2.
- Nota de voz: 1×1 (incluso 56 dp), 2×1 y 2×2.

## Rediseño de Cuentas y datos de transferencia por NekoAI (2026-12-17)

Solo JavaScript (`react-native-svg` y `expo-linear-gradient` ya venían): **no hace falta un build nuevo de EAS**.
La API tiene que tener los cambios de `CAMBIOS_CUENTAS_Y_TRANSFERENCIAS.md` (catálogo de tarjetas, color y logo de
los bancos, `PATCH /Cards/{id}`, `/transfer-info`, borrador `transferInfo` y la herramienta
`mis_datos_de_transferencia`) con su migración.

| Pieza | Archivos |
|---|---|
| **Tarjetas de crédito**: el plástico es el protagonista (imagen del catálogo o diseño con el color y logo del banco), disponible con barra de uso, "A pagar" con vencimiento, "Ya pagué" y "Estados de cuenta". Las adicionales asoman detrás. Las líneas de crédito llevan el logo del banco | `components/accounts/AccountTiles` (`CreditAccountTile`), `CardArt`, `BankLogo` |
| **Cuentas** (corriente, vista, prepago, efectivo, ahorro): logo y franja con el color del banco, saldo grande, tarjetas como miniaturas con "+", "Compartir datos" y "Actualizar saldo" | `components/accounts/AccountTiles` (`MoneyAccountTile`) |
| **Hoja de detalle** al tocar una cuenta: cupo, a pagar, acciones explicadas en filas, tarjetas (editar diseño / eliminar) y "Eliminar cuenta" al final. Los modales de cada acción se abren encima | `components/accounts/AccountDrawer` |
| **Agregar o editar tarjeta** con vista previa en vivo y selector de diseño (automático o del catálogo). Antes solo se podía crear | `components/accounts/CardFormModal`, `services/accountsService.ts` (`getCardProducts`, `createCard`, `updateCard`) |
| Logos e imágenes: rutas relativas de la API resueltas contra `EXPO_PUBLIC_ASSETS_BASE_URL` (por defecto `https://econeko.cl`, que sirve `public/` del web). Los `.svg` van con `SvgUri`. Si no cargan: iniciales sobre el color del banco o el diseño generado | `lib/assets.ts` |
| Estados de cuenta: "Subir PDF" o "Ingresar a mano" (el editor en blanco) | `components/statements/StatementsModal` |
| Datos de transferencia con etiqueta arriba y dato abajo; "Copiar todo" y "Compartir" entregan solo los datos, uno por línea (titular, RUT, tipo, número, banco, correo), armados en la app | `components/transfer/TransferInfoDetails`, `services/transferInfoService.ts` (`buildShareText`) |
| Borrador **"Datos de transferencia"** (NekoAI los guarda desde el chat, notas de voz o la llamada) con su editor | `services/aiDraftsService.ts`, `components/ai/draftDisplay.ts`, `DraftCard`, `TransferInfoDraftEditor` |

Se quitaron `components/cards/AccountCard.tsx` y `AddCardModal.tsx` (los reemplazan los tiles y `CardFormModal`).
`Account` y `CardItem` (`types/finance.ts`) suman `bankLogoUrl`, `bankColor`, `cardProductId`, `productName` e `imageUrl`.

### A revisar en el teléfono
- No se pudo abrir en un dispositivo aquí: el chequeo de tipos pasa sin errores nuevos (quedan los 6 que ya había en
  `VoiceCallScreen`, `NekoConversation`, `ConfirmAllDrafts` y `app/_layout`).
- La hoja de detalle queda abierta mientras se usa una acción (Ya pagué, Estados de cuenta…): en Android el modal
  de la acción aparece encima. Si en algún teléfono quedara detrás, la salida simple es cerrar la hoja antes de abrirlo.

## Enviar mis datos por WhatsApp, Instagram… y "Mis datos" en los widgets (2026-12-17, solo app)

Solo JavaScript (`expo-clipboard`, `expo-secure-store` y `react-native-android-widget` ya venían):
**no hace falta un build nuevo de EAS**. No requiere cambios en la API. Es propio de la app: la web no lo tiene.

| Pieza | Archivos |
|---|---|
| Ícono de **compartir** (en vez del avión de enviar) en todo lo que lleva a los datos de transferencia: botón "Compartir datos" de cada cuenta, fila de la hoja de detalle, botón del encabezado de Cuentas y borrador de NekoAI | `components/accounts/AccountTiles`, `AccountDrawer`, `screens/CardsScreen`, `components/ai/draftDisplay.ts` |
| La tarjeta de datos tiene **"Copiar todo"** y **"Enviar"**. "Enviar" abre una hoja con la vista previa del texto, "Copiar datos" y las apps: WhatsApp, Telegram, Instagram, Mensajes, Correo y "Más apps" (el menú de compartir del teléfono). Funciona igual en Cuentas, en el chat y en la llamada | `components/transfer/TransferInfoDetails`, `SendTransferSheet` (nuevo) |
| Abrir cada app con el texto ya escrito (`whatsapp://send?text=`, `tg://msg?text=`, `sms:?body=`, `mailto:`). Instagram no acepta texto en el enlace: se copia y se abren los mensajes directos con un aviso "pégalos en el chat". Si la app no está, se prueba su web y después el menú de compartir | `lib/shareTargets.ts` (nuevo) |
| Botón **"Mis datos"** en los widgets: copia los datos principales **sin abrir la app**, con un aviso (Toast) y ✓ "¡Copiado!" por 2 segundos. NekoAI: píldora "Mis datos" arriba a la derecha (2 filas) o tercer botón redondo naranjo (1 fila, si hay espacio). Te quedan hoy: botón chico junto al ojo y actualizar (desde ~4 columnas) | `widget/NekoAssistantWidget`, `widget/guide/NekoGuideWidget`, `widget/ui.tsx` (botones con `action`, íconos copiar y ✓), `widget/links.ts` (`COPY_TRANSFER_ACTION`), `widget/widgetTaskHandler` |
| Los datos que copian los widgets: se guardan en **SecureStore** (son el RUT y el número de cuenta) cada vez que la app trae los datos de transferencia; si no hay nada guardado, el widget los pide a la API con la sesión guardada. Se borran al cerrar sesión | `lib/transferShareCache.ts` (nuevo), `services/transferInfoService.ts` (`getTransferInfo`), `widget/transfer/copyTransferInfo.ts`, `context/AuthContext` |

### Para tener en cuenta
- Los íconos de cada app son genéricos (globo de chat, avión, cámara…) con el color y el nombre de la app: lucide ya no
  trae logos de marcas y no se dibujan a mano.
- Los widgets que ya están en el escritorio muestran el botón nuevo en su próxima actualización (o al quitarlos y
  ponerlos de nuevo). Las vistas previas del selector de widgets no cambiaron.
- Copiar desde el widget usa el portapapeles por detrás: en Android 13+ el sistema muestra su propio aviso de "copiado".
- Sin probar en un teléfono: el chequeo de tipos no suma errores nuevos.

## Arreglo: el teclado tapaba los campos en Android (2026-12-17, solo app)

Solo JavaScript: **no hace falta un build nuevo de EAS**.

Con edge-to-edge (obligatorio en Android desde Expo SDK 54) la ventana ya no se achica al abrir el teclado, y
`KeyboardAvoidingView` solo actuaba en iOS (`behavior` undefined en Android): el teclado tapaba la contraseña, el chat
de NekoAI y los campos de los modales.

| Pieza | Archivos |
|---|---|
| `behavior="padding"` también en Android. Cubre todas las pantallas (login, registro, chat, Ingresos…) | `components/ui/Screen.tsx` |
| Lo mismo en todos los modales con formulario, y el modal a pantalla completa (`statusBarTranslucent`, `navigationBarTranslucent`) para que el teclado y el modal se midan igual | `components/ui/ModalSheet.tsx` |

Si en algún teléfono la ventana sí se achica, `KeyboardAvoidingView` calcula 0 y no suma espacio de más.

## Rutina, revisión con periodicidad, planes desde la API y créditos de a poco (2026-12-18)

Solo JavaScript: **no hace falta un build nuevo de EAS**. Necesita la API con la migración `ReviewFrequency`
(`PUT /habit/settings` con `reviewFrequency`) y `GET /Plans/catalog`; con una API antigua la app sigue funcionando
(revisión semanal y precios del respaldo).

| Pieza | Archivos |
|---|---|
| **Revisión con periodicidad**: "Cada cuánto" (cada semana, cada 2 semanas, una vez al mes, sin recordatorio), "El primer… del mes" en mensual, título "Revisión" y textos según la periodicidad | `services/habitService.ts` (`ReviewFrequency`, `REVIEW_FREQUENCY_LABELS`, `notify`), `screens/WeeklyReviewScreen.tsx` |
| La campanita solo avisa la revisión los 3 primeros días de cada ciclo (`notify`) y ya no muestra "Próxima revisión / Próximo cierre" al pie | `components/home/NotificationsBell.tsx` |
| **Rutina** (en la web es un grupo del navbar): en Mi cuenta, Revisión, Cierre del periodo y Reportes por correo con su estado ("Toca ahora", "Pendiente · 2/3 listos", "Próxima: …") y **Recordatorios**, que abre la revisión y baja directo a los ajustes. Punto ámbar en el ícono de Mi cuenta del inicio si hay algo pendiente | `screens/AccountScreen.tsx`, `screens/DashboardScreen.tsx`, `components/ui/Screen.tsx` (`scrollRef`) |
| **Precios y límites desde la API** (`GET /Plans/catalog`, público): se piden al abrir y al volver a la app; mientras tanto, la copia guardada o el respaldo. Nombres, créditos diarios, correos al mes, costo de cada acción y preguntas frecuentes salen de ahí | `context/PlanCatalogContext.tsx` (nuevo, en `app/_layout.tsx`), `config/plans.ts` (igual que la web), `lib/storage.ts` (`planCatalogStorage`), `services/planService.ts`, `context/PlanContext.tsx`, `screens/PlansScreen.tsx` |
| **Créditos visibles de a poco**: sin barra fija en el chat; indicador chico en la cabecera desde el 30 %, aviso sobre el cuadro de texto desde el 10 % (30 % en Gratis) y chat bloqueado con un mensaje amable. Nunca se muestran mensajes restantes | `lib/credits/creditState.ts` (igual que la web), `context/CreditsContext.tsx`, `components/credits/CreditsIndicator.tsx` y `CreditsNotice.tsx` (nuevos), `screens/ChatScreen.tsx`; se borró `CreditsBar.tsx` |
| Bloqueo por acción: si no alcanza para leer un documento o una nota de voz, se avisa solo eso. Los 402 dicen la hora de recarga del teléfono | `context/NekoChatContext.tsx` (`flashNotice`), `components/neko/NekoComposer.tsx`, `lib/apiClient.ts`, `lib/events.ts` (eventos con datos) |
| Llamada: "Te alcanza para unos N minutos" al llamar y en la tarjeta del inicio, aviso "Te queda alrededor de 1 minuto" y pantalla "Por hoy no alcanza para una llamada" con "Ver planes" | `hooks/useVoiceCall.ts` (`nearCreditsLimit`), `screens/VoiceCallScreen.tsx`, `components/neko/CallNeko.tsx` |
| Planes: detalle de créditos de hoy (usados de total, hora de recarga y costo de cada acción) | `components/credits/CreditsDetailCard.tsx` |
| **Inicio**: "Te quedan", "Máximo al día" y "Cuando llegue tu sueldo" en tarjetas con franja y degradé según el estado; lo que opina Neko en una línea con "¿Por qué?" (en la web va en el globo del asistente flotante); "¿Por qué este número?" en su propia tarjeta; saldos viejos con Neko revisando la cuenta; cuotas, por recibir, cupo, patrimonio y cuentas con el color de su estado. Sin "Nuevo ingreso" en el inicio (sigue en Ingresos) | `components/guide/SpendingGuideHome.tsx`, `screens/DashboardScreen.tsx`, `components/ui/theme.ts` |
| Resumen del periodo con franja tricolor y gráficos con fondo crema | `components/guide/PeriodSummaryCard.tsx`, `components/dashboard/charts/chartKit.tsx`, `DashboardCharts.tsx` |

### Quedan fuera a propósito
- El asistente flotante de la web (Neko con poses, globo con consejos al azar y "ok" al confirmar): en la app el botón
  flotante es la llamada. Sus consejos al azar (`RANDOM_TIPS` en `nekoTips.ts` de la web) no se copiaron.
- El simulador de créditos de desarrollo (`econekoCredits` en la consola del navegador).

### A revisar en el teléfono
- No se pudo abrir en un dispositivo aquí: el chequeo de tipos no suma errores (quedan los 6 de antes) y
  `npx expo export --platform android` arma el bundle sin errores.

## Uso de NekoAI, plan Gratis con cupos y rediseño de Planes (2026-12-18)

Solo JavaScript: **no hace falta un build nuevo de EAS**. Necesita la API con `GET /credits/usage`, `free` en
`GET /credits/me`, `freeLimits` en `GET /Plans/catalog` y el error `PLAN_LIMIT_REACHED` (migración `PlanGratisCupos`).
Con una API antigua la app sigue funcionando: Gratis se ve como antes (créditos) y Uso de NekoAI muestra el error al
cargar el historial.

| Pieza | Archivos |
|---|---|
| **Uso de NekoAI** (en Mi cuenta, bajo el plan): créditos de hoy, filtro 7 / 30 / 90 días, totales, "En qué gastas tus créditos" con barras por acción y "Créditos por día" apilado con la línea del plan; se toca un día para ver su detalle. En Gratis, cantidades en vez de créditos | `screens/CreditsUsageScreen.tsx` y `components/credits/CreditUsageCharts.tsx` (nuevos), `app/(app)/uso.tsx`, `app/(app)/_layout.tsx`, `screens/AccountScreen.tsx`, `services/creditsService.ts` (`getCreditUsage`) |
| **Plan Gratis con cupos**: mensajes del día, documentos y llamada de la semana (más en la primera semana). El chat dice cuántos mensajes quedan, avisa con 2 y se bloquea con el texto de lo que se acabó y cuándo vuelve. Los 402 `PLAN_LIMIT_REACHED` muestran el mensaje de la API | `config/plans.ts` y `lib/credits/creditState.ts` (iguales que la web), `context/CreditsContext.tsx` (`free`, `voiceLabel`), `context/PlanCatalogContext.tsx` (`freeLimits`), `lib/apiClient.ts` (`isPlanLimitReached`), `context/NekoChatContext.tsx`, `components/neko/NekoComposer.tsx`, `components/credits/CreditsNotice.tsx`, `CreditsIndicator.tsx`, `CreditsDetailCard.tsx` (cupos de Gratis) |
| **Llamada en Gratis**: "Tu llamada de esta semana dura hasta 2 min", aviso "Ya casi termina tu llamada", cierre `plan_limit` ("Terminó tu llamada del plan Gratis") y "Ya usaste tu llamada" con cuándo vuelve | `services/voiceService.ts`, `hooks/useVoiceCall.ts`, `screens/VoiceCallScreen.tsx`, `components/neko/CallNeko.tsx` |
| Reportes en Gratis: la sección de NekoAI explica que el reporte llega sin su comentario | `components/reports/ReportFormModal.tsx` |
| **Planes rediseñados**: las tres tarjetas con las mismas cuatro filas (mensajes, documentos, llamada, reportes), "N× más" en los pagados, Plus primero, Premium en dorado; franja "Todos los planes incluyen"; tabla con color por plan (Gratis gris, Plus oscuro y enmarcado, Premium dorado) y precio bajo cada nombre; preguntas con el plan Gratis; "Último paso" en dorado. El detalle de créditos pasó a Uso de NekoAI | `components/plans/PlanCard.tsx`, `screens/PlansScreen.tsx`, `components/ui/theme.ts` (`amber200`, `amber300`) |

### Quedan fuera a propósito
- La ventana de pago de Mercado Pago de la web (en la app se paga con Google Play).

### A revisar en el teléfono
- No se pudo abrir en un dispositivo aquí: el chequeo de tipos no suma errores (quedan los 6 de antes) y
  `npx expo export --platform android` arma el bundle sin errores.

## Inicio rediseñado: menos tarjetas y Neko explica cada sección (2026-12-21)

Solo JavaScript: **no hace falta un build nuevo de EAS** ni cambios en la API.

| Pieza | Archivos |
|---|---|
| **Una sola tarjeta para tu plata**: "Te quedan hoy" grande y, debajo, la franja "Te llega +$X" → "Cuando llegue tu sueldo" con su estado (No alcanza / Te recuperas / Vas bien). La cuenta paso a paso se despliega dentro de la misma tarjeta. Reemplaza las tres tarjetas en fila, la línea de lo que opina Neko, "¿Por qué este número?" y "Por recibir" | `components/guide/SpendingGuideHome.tsx` |
| Máximo al día y patrimonio lado a lado; uso del cupo con el estado junto al % usado | `components/guide/SpendingGuideHome.tsx` |
| **Tus cuotas**: un total ("por pagar en total · terminas en febrero") y una fila por mes, primero el próximo estado marcado "ya descontado" (más de 4 meses se resumen) | `components/guide/SpendingGuideHome.tsx` |
| **Revisa tus cuentas** y los saldos viejos pasan a la **campanita**: un aviso con cada cuenta y "Ir a cuentas". Solo suma al contador si alguna está vieja (stale) | `components/home/NotificationsBell.tsx` (props `accounts`, `oldestDataDate`), `screens/DashboardScreen.tsx` |
| **Un solo bloque de gráficos**: "Ganaste, gastaste y en qué" con los tres números y pestañas **En qué** / **Mes a mes** / **Por día** ("Por día" usa las fechas del periodo). "Gasto por categoría" se fue porque repetía "En qué" | `components/dashboard/PeriodInsightsCard.tsx` (nuevo), `charts/chartKit.tsx` (`ChartFrame`), `MonthlyFlowChart` y `WeekdaySpendingChart` (prop `bare`), `guide/PeriodSummaryCard.tsx` (exporta `Stat` y `CategoryRow`); se borraron `charts/DashboardCharts.tsx` y `charts/CategorySpendingChart.tsx` |
| **Botón de ayuda de Neko** (carita + "?") en cada tarjeta del inicio: al tocarlo, Neko se asoma desde abajo con un globo (título, texto, viñetas y un botón; si no hay botón, "Hablar con Neko"). Punto amarillo cuando hay algo nuevo: "Lo que aprendimos" del periodo o cuando vas en rojo | `components/neko/NekoHelpButton.tsx` (nuevo: `NekoHelpButton`, `NekoSpeechBubble`) |

Diferencias con la web: en la app no hay gato flotante que hable solo, así que el mensaje de cómo vas lo dice Neko al
tocar la ayuda de "Te quedan hoy" (con punto amarillo si vas en rojo), y "Revisa tus cuentas" va en la campanita en
vez del punto de la mascota. El cierre del periodo sigue usando `PeriodSummaryCard` sin cambios.

### A revisar en el teléfono
- No se pudo abrir en un dispositivo aquí: el chequeo de tipos no suma errores (quedan los 6 de antes) y
  `npx expo export --platform android` arma el bundle sin errores.

## Neko flotante, como en la web (2026-12-21)

Solo JavaScript (y 6 imágenes nuevas en `assets/neko/`): **no hace falta un build nuevo de EAS** ni cambios en la API.

| Pieza | Archivos |
|---|---|
| **Neko flota abajo a la derecha** sobre la barra de pestañas, con las 6 poses de la web (quieto respirando, hablando, escuchando, pensando, apuntando, "ok") y su globo de diálogo a la izquierda (título, texto, viñetas, botón, "Silenciar consejos"). Se esconde en NekoAI y con el teclado abierto; "Atrás" cierra el globo. Reemplaza al botón de llamar (`CallNekoFab`) | `components/neko/NekoFloatingAssistant.tsx` (nuevo), `components/neko/mascot/mascotConfig.ts` (nuevo), `assets/neko/*.png` (los sprites de la web), `app/(app)/_layout.tsx`, `components/neko/CallNeko.tsx` |
| **Punto coral** cuando tiene algo que contarte: borradores por confirmar, documentos sin enviar en el chat, un consejo urgente de `/habit` o el aviso de la pantalla que no has visto. Cada toque cuenta uno ("1 de 3 · toca a Neko para ver lo siguiente") | `components/neko/NekoFloatingAssistant.tsx` |
| **Menú al tocarlo** (lo distinto de la web, que abría el chat): cuando ya no queda nada que contar, ofrece **Ir al chat**, **Mandar un audio** y **Llamar**. "Hablar con Neko" en los globos también abre este menú | `components/neko/NekoFloatingAssistant.tsx`, `context/NekoMascotContext.tsx` (`showMenu`) |
| **Mandar un audio**: la tarjeta del widget "Nota de voz" dentro de la app. Graba al tiro, se envía por detrás (`sendWidgetVoiceNote`: misma conversación del día, borradores a la bandeja y notificación al terminar). Neko escucha mientras grabas y piensa mientras se envía | `components/neko/VoiceNoteSheet.tsx` (nuevo) |
| **Estado de Neko** (igual que la web): pose, globo único, avisos que publica cada pantalla (`usePublishNekoMessage`), actividad (`useReportNekoActivity`), consejos de `/habit` (cerrar con la X = no volver a insistir) y "Silenciar consejos" guardado en el teléfono | `context/NekoMascotContext.tsx` (nuevo), `lib/nekoEvents.ts` (nuevo: "ok" al confirmar un borrador o cuando NekoAI deja uno, en `aiDraftsService`, `documentsService` y `NekoChatContext`) |
| **Consejos automáticos** con las reglas de la web: saludo la primera vez, primer globo a los 18–25 s, 4 min entre globos, sin repetir los últimos 6; capas `/habit` → la pantalla → consejos random. Los consejos de audio abren la nota de voz | `components/neko/mascot/useNekoTipsEngine.ts` (nuevo), `components/neko/nekoTips.ts` (`RANDOM_TIPS` y textos de "suéltalo aquí" pasados a "mándamelo por el chat") |
| **Ayuda de cada sección** por el Neko flotante: el botón carita + "?" ahora hace hablar a Neko en su globo (antes se asomaba desde abajo). Queda marcado mientras su globo está abierto | `components/neko/NekoHelpButton.tsx` (prop `id` nueva, `pose` en vez de `mood`; se fue `NekoSpeechBubble`), `guide/SpendingGuideHome.tsx`, `dashboard/PeriodInsightsCard.tsx` |
| **El inicio publica sus avisos** como la web: cómo vas (Neko lo dice solo una vez por sesión) y "Revisa tus cuentas" (sale de la campanita) | `guide/SpendingGuideHome.tsx`, `home/NotificationsBell.tsx` (sin props `accounts` ni `oldestDataDate`), `screens/DashboardScreen.tsx` |

Lo que no se portó: la consola de depuración `window.__nekoDebug` de la web.

### A revisar en el teléfono
- No se pudo abrir en un dispositivo aquí: el chequeo de tipos no suma errores (quedan los 6 de antes) y
  `npx expo export --platform android` arma el bundle con los 6 sprites.
- Que Neko no tape el final de las listas en pantallas chicas, y el tamaño del globo con viñetas.
- "Mandar un audio" con la app abierta: permiso de micrófono la primera vez, notificación al terminar y el punto
  coral de Neko al quedar borradores.

## Pendiente

- Ninguna pantalla de la web queda sin migrar. Quedan fuera a propósito: la landing (sus textos nuevos no aplican a la app), las páginas legales
  (se abren en econeko.cl) y la vuelta de Mercado Pago (`/planes/retorno`), que en la app no existe.
- Opcional en la web: mostrar en Planes que un plan pagado con Google Play se administra en la app
  (hoy la API ya responde 409 con ese mensaje si se intenta cambiar o cancelar desde la web).
