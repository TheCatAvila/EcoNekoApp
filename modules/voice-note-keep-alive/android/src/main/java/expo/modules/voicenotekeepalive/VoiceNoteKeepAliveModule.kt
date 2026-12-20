package expo.modules.voicenotekeepalive

import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Enciende y apaga VoiceNoteSendService desde JavaScript (src/widget/voiceNote/sendWidgetVoiceNote.ts).
 * start() debe llamarse con la tarjeta del widget aún visible: Android no deja partir un servicio en primer
 * plano desde segundo plano.
 */
class VoiceNoteKeepAliveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VoiceNoteKeepAlive")

    /** true si alcanzó a pedirlo; false si Android lo rechazó (el envío sigue igual, sin protección). */
    Function("start") { title: String, body: String ->
      val context = appContext.reactContext ?: return@Function false
      VoiceNoteSendService.stopRequested = false
      val intent = Intent(context, VoiceNoteSendService::class.java)
        .putExtra(VoiceNoteSendService.EXTRA_TITLE, title)
        .putExtra(VoiceNoteSendService.EXTRA_BODY, body)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
        else context.startService(intent)
        true
      } catch (e: Exception) {
        false
      }
    }

    Function("stop") {
      VoiceNoteSendService.requestStop()
    }
  }
}
