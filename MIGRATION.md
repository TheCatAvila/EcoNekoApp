# Migración desde EcoNekoWeb

Este archivo registra hasta qué versión de **EcoNekoWeb** (React + Vite) está migrada la app.
Al migrar nuevos cambios de la web, revisa los commits posteriores a la última entrada y agrega una nueva.

| Fecha | Versión de la web | Qué se migró |
|---|---|---|
| 2026-11-12 | `a5c19f4` (Update: chatbot) | Migración inicial: auth, dashboard, egresos, tarjetas y chat NekoAI |
| 2026-11-12 | `a5c19f4` + cambios "Navbar común, dashboard rediseñado, tarjetas agrupadas por tipo y sección de Ingresos" (aún sin commit en el repo web al momento de migrar) | Pestaña Ingresos, dashboard con métricas arriba y franja de liquidez compacta, tarjetas agrupadas por tipo de cuenta, encabezados de página con sus propias acciones |
| 2026-11-29 | EcoNekoWeb con NekoAI por voz (etapa 6) | **Fase 1:** llamada de voz con NekoAI (Gemini Live vía la API), widget de Android, atajo del ícono, botón flotante de llamada y tarjeta en el inicio, bandeja de borradores básica (confirmar / descartar) |

## Equivalencias principales

- `src/pages/*Page.tsx` (web) → `src/screens/*Screen.tsx` (app)
- `components/layout/AppLayout.tsx` (navbar web) → barra de pestañas en `app/(app)/_layout.tsx`
- `components/layout/PageHeader.tsx` → `src/components/ui/PageHeader.tsx`
- `src/services`, `src/lib`, `src/types`, `src/hooks` → casi idénticos en ambos proyectos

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

### Pendiente (fase 2)

Chat de NekoAI con conversaciones del servidor, borradores bajo cada mensaje con su editor completo,
documentos adjuntos, planes y pago, gráficos del inicio, estados de cuenta, edición de movimientos y
el resto de los cambios de la web posteriores al 12-11.
