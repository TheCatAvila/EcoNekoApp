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

## Pendiente

**Fase 2d — Planes, reportes y ajustes**
- Planes y pago **con Google Play Billing** (decidido el 2026-12-05): la política de pagos de Google Play
  exige su sistema de cobro para suscripciones digitales compradas en la app; la web sigue con Mercado Pago.
  La app ya no abre Mercado Pago (se quitó de `PlanContext`) ni debe enlazar a pagar en la web. Falta:
  - Productos de suscripción en la Play Console (Plus y Premium, mensual/anual, prueba de 7 días)
  - Módulo nativo de compras (ej. `react-native-iap` / `expo-iap`) → **build nuevo de EAS**
  - API: verificar el purchase token con la Google Play Developer API, recibir las notificaciones de
    Play (RTDN por Pub/Sub) y guardar en `UserPlan` el origen (`MercadoPago` | `GooglePlay`)
  - Reglas: un solo plan por usuario sin importar dónde lo pagó; se administra donde se compró;
    no se puede tener una suscripción activa en ambas plataformas a la vez
  - Pantalla de planes (`PlansPage`, `PlanCard`) y tarjeta de créditos detallada
- Reportes por correo: lista, formulario, historial de envíos, "enviar ahora" (revisar en Android que
  `lib/reportSchedule.ts` formatee bien las fechas con `Intl` y zona horaria; si no, armarlas a mano)
- Ajustes de cuenta, aviso de re-aceptación de Términos (`ConsentGate`), tips de NekoAI por pantalla
- Ingreso con Google: requiere un módulo nativo (ej. `@react-native-google-signin/google-signin`),
  los client ID de Android y **un build nuevo de EAS**
