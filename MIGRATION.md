# Migración desde EcoNekoWeb

Este archivo registra hasta qué versión de **EcoNekoWeb** (React + Vite) está migrada la app.
Al migrar nuevos cambios de la web, revisa los commits posteriores a la última entrada y agrega una nueva.

| Fecha | Versión de la web | Qué se migró |
|---|---|---|
| 2026-11-12 | `a5c19f4` (Update: chatbot) | Migración inicial: auth, dashboard, egresos, tarjetas y chat NekoAI |
| 2026-11-12 | `a5c19f4` + cambios "Navbar común, dashboard rediseñado, tarjetas agrupadas por tipo y sección de Ingresos" (aún sin commit en el repo web al momento de migrar) | Pestaña Ingresos, dashboard con métricas arriba y franja de liquidez compacta, tarjetas agrupadas por tipo de cuenta, encabezados de página con sus propias acciones |
| 2026-11-29 | EcoNekoWeb con NekoAI por voz (etapa 6) | **Fase 1:** llamada de voz con NekoAI (Gemini Live vía la API), widget de Android, atajo del ícono, botón flotante de llamada y tarjeta en el inicio, bandeja de borradores básica (confirmar / descartar) |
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

## Pendiente

**Fase 2b — Egresos, Ingresos e Inicio**
- Egresos rediseñados: selector de mes, movimientos por día y por categoría, vista de egresos fijos,
  editar/eliminar movimientos (`TransactionEditModal`, `transactionsService` ya está portado)
- Ingresos: ingresos por recibir, ingresos fijos con cambios de monto, ingresos con IA
- Inicio: gráficos (flujo mensual, gasto por categoría y por día de la semana) con react-native-svg

**Fase 2c — Cuentas y Cheques**
- Historial de estados de cuenta, editor y eliminar (`statementsService` de la app sigue en la versión
  anterior porque `CardsScreen` usa su firma vieja: actualizarlo junto con esa pantalla)
- Cuadrador (`ReconcileModal`), detección de suscripciones, eliminar cuentas y tarjetas
- Cheques: fecha de cobro/depósito y cambios de estado

**Fase 2d — Planes, reportes y ajustes**
- Planes y pago: `PlansPage`, `PlanCard`, `CheckoutModal` (`PlanContext.purchase` ya abre Mercado Pago
  en el navegador y sincroniza al volver a la app), tarjeta de créditos detallada
- Reportes por correo: lista, formulario, historial de envíos, "enviar ahora" (revisar en Android que
  `lib/reportSchedule.ts` formatee bien las fechas con `Intl` y zona horaria; si no, armarlas a mano)
- Ajustes de cuenta, aviso de re-aceptación de Términos (`ConsentGate`), tips de NekoAI por pantalla
- Ingreso con Google: requiere un módulo nativo (ej. `@react-native-google-signin/google-signin`),
  los client ID de Android y **un build nuevo de EAS**
