// plugins/withVoiceNoteActivity.js
/*
 * Tarjeta de nota de voz encima del escritorio (la abre el widget "Nota de voz").
 *
 * Agrega al proyecto Android una segunda pantalla de React Native, VoiceNoteActivity, con fondo transparente:
 * así la tarjeta se ve sobre el escritorio sin abrir la app completa. Dibuja el componente "NekoVoiceNote"
 * (registrado en index.js) y se abre solo con el enlace econeko-nota://grabar, que no está exportado: solo la
 * propia app (el widget) puede abrirla.
 *
 * Como cambia el proyecto nativo, después de modificar este archivo hay que hacer un build nuevo de EAS.
 */
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

const ACTIVITY_NAME = '.VoiceNoteActivity';
const THEME_NAME = 'Theme.EcoNeko.VoiceNote';
const SCHEME = 'econeko-nota';
const HOST = 'grabar';

const activityKotlin = (pkg) => `package ${pkg}

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * Tarjeta de nota de voz del widget (generada por plugins/withVoiceNoteActivity.js, no editar a mano).
 * Usa el mismo motor de JavaScript que la app; si la app está abierta, comparten el estado.
 * No pasa por ReactActivityDelegateWrapper: así no muestra la pantalla de carga de la app.
 */
class VoiceNoteActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "NekoVoiceNote"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
`;

function withVoiceNoteManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.activity = (app.activity ?? []).filter((a) => a.$['android:name'] !== ACTIVITY_NAME);
    app.activity.push({
      $: {
        'android:name': ACTIVITY_NAME,
        'android:theme': `@style/${THEME_NAME}`,
        // Solo la propia app la abre (el widget arma el enlace con el paquete de EcoNeko)
        'android:exported': 'false',
        // Es una tarjeta de paso: no aparece en recientes y se cierra sola si el usuario se va
        'android:excludeFromRecents': 'true',
        'android:noHistory': 'true',
        'android:taskAffinity': `${cfg.android?.package ?? ''}.notadevoz`,
        'android:screenOrientation': 'portrait',
        'android:configChanges': 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode',
        'android:windowSoftInputMode': 'adjustResize',
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          data: [{ $: { 'android:scheme': SCHEME, 'android:host': HOST } }],
        },
      ],
    });
    return cfg;
  });
}

function withVoiceNoteTheme(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults;
    styles.resources.style = (styles.resources.style ?? []).filter((s) => s.$.name !== THEME_NAME);
    const item = (name, value) => ({ $: { name }, _: value });
    styles.resources.style.push({
      $: { name: THEME_NAME, parent: 'Theme.AppCompat.Light.NoActionBar' },
      item: [
        item('android:windowIsTranslucent', 'true'),
        item('android:windowBackground', '@android:color/transparent'),
        item('android:windowNoTitle', 'true'),
        item('android:windowAnimationStyle', '@android:style/Animation.Translucent'),
        item('android:statusBarColor', '@android:color/transparent'),
        item('android:navigationBarColor', '@android:color/transparent'),
        item('android:windowLightStatusBar', 'false'),
      ],
    });
    return cfg;
  });
}

function withVoiceNoteKotlin(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkg = cfg.android?.package;
      if (!pkg) throw new Error('withVoiceNoteActivity: falta android.package en app.json');
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.'));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'VoiceNoteActivity.kt'), activityKotlin(pkg));
      return cfg;
    },
  ]);
}

module.exports = function withVoiceNoteActivity(config) {
  return withVoiceNoteKotlin(withVoiceNoteTheme(withVoiceNoteManifest(config)));
};
