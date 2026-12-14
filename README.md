# EcoNekoApp

App móvil de **EcoNeko** (gestor financiero con asistente IA), migrada desde la versión web en React + Vite.

- **Expo SDK 58** (React Native 0.88) + **expo-router** (navegación por archivos)
- **NativeWind v4** (Tailwind CSS en React Native; usa Tailwind v3)
- TypeScript

## Cómo probarla en el teléfono (APK)

La app usa código nativo (llamada con NekoAI, widgets, nota de voz, compras, ingreso con Google), así que
**Expo Go no sirve**: hay que generar un APK con [EAS Build](https://docs.expo.dev/build/introduction/) e
instalarlo en el teléfono Android. Hay dos tipos de APK:

| Para qué | Perfil | Comando | API |
|---|---|---|---|
| **Desarrollar**: el APK trae el cliente de desarrollo y carga el JS desde tu PC; los cambios se ven al guardar | `development` | `npm run build:dev` | La de tu `.env` |
| **Probar como usuario**: APK independiente, funciona sin PC; para pasárselo a otros o probar los widgets "de verdad" | `qa` | `npm run build:qa` | QA en Cloud Run (está en `eas.json`) |

> `production` genera un `.aab` para Google Play (no se instala directo), y `preview` no tiene la URL de la API:
> EAS no sube tu `.env` porque está en `.gitignore`. Para probar sin PC, usa `qa`.

### 1. Preparar (solo la primera vez)

```bash
npm install
npx expo install --fix            # fija las versiones compatibles con el SDK de Expo
npm install -g eas-cli
eas login                         # tu cuenta de Expo (dueña del proyecto en app.json)
cp .env.example .env              # solo para el perfil development: URL de la API y client ID de Google
```

> Las dependencias de Expo están con `"*"` en `package.json` a propósito: `expo install --fix`
> las fija en las versiones exactas compatibles con SDK 58. Haz commit del `package.json` y el
> `package-lock.json` resultantes.

En el `.env`, `localhost` **no funciona** desde el celular: usa la URL **https** de la API (ej. la de Cloud Run
QA). La llamada usa `wss://` sobre esa misma URL, así que una API local con certificado autofirmado no sirve.

### 2. Generar el APK

```bash
npm run build:qa                  # o npm run build:dev
```

La compilación corre en los servidores de Expo (unos 10–20 min). La primera vez, EAS pregunta si genera la
llave de firma (*keystore*): responde que sí y la guarda en tu cuenta; las siguientes compilaciones usan la misma.
Al terminar, la consola muestra un **enlace y un código QR**; también queda en
[expo.dev](https://expo.dev) → proyecto `econekoapp` → *Builds*.

### 3. Instalarlo en el teléfono

1. Abre el enlace o escanea el QR **con el teléfono** y descarga el APK.
2. Ábrelo. Android pide permiso para *instalar apps desconocidas* desde el navegador o el gestor de archivos: dáselo.
3. Si ya tienes EcoNeko instalado **desde Google Play**, desinstálalo antes: Play firma con otra llave y Android
   no deja instalar encima ("App no instalada"). Entre APKs de EAS (`development` y `qa`) no hace falta: comparten
   la llave, así que el nuevo reemplaza al anterior y mantienes la sesión.

### 4. Usarlo

- **APK `qa`**: abre EcoNeko e inicia sesión con una cuenta de QA. Listo.
- **APK `development`**: en la PC, con el teléfono en la **misma red wifi**:

  ```bash
  npx expo start
  ```

  Abre EcoNeko en el teléfono y elige tu PC en la lista (o escanea el QR de la consola). Al guardar un archivo, la
  app se recarga sola. Si la red no deja conectar (wifi de la U o del trabajo), usa `npx expo start --tunnel`.

Solo hay que **volver a generar el APK** cuando cambian dependencias nativas, `app.json`, `plugins/` o los PNG
de los widgets; los cambios de JS se ven en el APK `development` sin compilar. En el APK `qa` cualquier cambio
necesita un APK nuevo.

### Probar los widgets y la llamada

- **Widgets**: mantén presionado el escritorio → *Widgets* → **EcoNeko** → arrastra "Te quedan hoy", "NekoAI" o
  "Nota de voz". Después de instalar un APK nuevo, quita los widgets y ponlos de nuevo para que se dibujen con
  el diseño nuevo.
- **Atajo de llamada**: mantén presionado el ícono de EcoNeko → *Llamar a NekoAI*.
- **Ingreso con Google**: necesita el SHA-1 de la llave de EAS registrado en Google Cloud (`eas credentials` →
  Android → muestra el SHA-1). Detalle en [`MIGRATION.md`](MIGRATION.md#ingreso-con-google).

### Ver errores

Con el teléfono conectado por USB y la depuración USB activada: `adb logcat | grep -i -E "ReactNativeJS|econeko"`.
En el APK `development`, los `console.log` también salen en la consola de `npx expo start`.

## Estructura

```
app/                      Rutas (expo-router)
  _layout.tsx             Providers + Stack raíz
  index.tsx               Redirige a /login o /dashboard según la sesión
  verify-email.tsx        Accesible con o sin sesión
  (auth)/                 Solo sin sesión (equivale a <GuestRoute />)
    login, register, forgot-password, reset-password
  (app)/                  Solo con sesión (equivale a <ProtectedRoute />), con barra de pestañas
    dashboard, ingresos, egresos, tarjetas, asistente
src/
  screens/                Pantallas (equivalen a src/pages de la web)
  components/
    ui/                   Kit base: Screen, ModalSheet, Select, DateField, Checkbox, botones...
    auth/ dashboard/ expenses/ cards/ chat/
  context/ hooks/ lib/ services/ types/   Lógica compartida (casi igual a la web)
```

## Diferencias con la versión web

| Web | Móvil |
|---|---|
| `react-router-dom` + navbar `AppLayout` | `expo-router` (pestañas para Inicio, Ingresos, Egresos, Tarjetas y NekoAI) |
| `localStorage` / `sessionStorage` | `AsyncStorage` (usuario), `expo-secure-store` (token), memoria (correo pendiente) |
| Cookie `econeko_auth` | Se mantiene la cookie y, si `/auth/login` devuelve `token`, también se envía como `Authorization: Bearer` |
| `<select>`, `<input type="date">`, checkbox | `Select`, `DateField` y `Checkbox` en `src/components/ui/form.tsx` |
| `window.confirm` / `alert` | `Alert.alert` (helper `confirm()` en `src/components/ui/feedback.tsx`) |
| `<input type="file">` (estado de cuenta) | `expo-document-picker` |
| `navigator.clipboard` | `expo-clipboard` |
| `bg-gradient-to-*` | `expo-linear-gradient` (componente `Gradient`) |
| `VITE_API_ECONEKOAPI_BASE_URL` | `EXPO_PUBLIC_API_ECONEKOAPI_BASE_URL` |

La landing page quedó solo en la web: la app parte en el login.

El registro de qué versión de la web está migrada está en [`MIGRATION.md`](MIGRATION.md).
