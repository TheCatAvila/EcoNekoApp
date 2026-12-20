package expo.modules.voicenotekeepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper

/**
 * Servicio en primer plano (tipo shortService) mientras se envía una nota de voz del widget.
 *
 * Desde Android 15, unos 5 segundos después de que la app pasa a segundo plano el sistema le corta la red,
 * salvo que tenga un servicio en primer plano o use WorkManager. La tarjeta del widget se cierra apenas se
 * graba, así que la subida alcanzaba a llegar a la API, pero la respuesta (15-25 s después: transcripción +
 * agente) ya no llegaba: el fetch fallaba con "No se pudo conectar" aunque el borrador sí se creaba.
 *
 * Con este servicio la app sigue siendo "válida" para la red hasta que llega la respuesta. Muestra una
 * notificación silenciosa ("Enviando tu nota de voz…") que se quita sola al terminar.
 */
class VoiceNoteSendService : Service() {

  companion object {
    private const val CHANNEL_ID = "envio-nota-de-voz"
    private const val NOTIFICATION_ID = 7341

    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"

    /** Se pidió detenerlo (puede llegar antes de que el servicio alcance a pasar a primer plano). */
    @Volatile
    var stopRequested = false

    @Volatile
    private var instance: VoiceNoteSendService? = null

    /** Lo detiene si ya está corriendo; si no, onStartCommand lo detiene al ver stopRequested. */
    fun requestStop() {
      stopRequested = true
      Handler(Looper.getMainLooper()).post { instance?.stopNow() }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    instance = this
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Enviando tu nota de voz…"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: "NekoAI la está anotando."

    try {
      val notification = buildNotification(title, body)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (e: Exception) {
      // El sistema no lo dejó pasar a primer plano: el envío sigue igual, sin esta protección
      stopNow()
      return START_NOT_STICKY
    }

    // El envío terminó antes de que el servicio alcanzara a partir
    if (stopRequested) stopNow()
    return START_NOT_STICKY
  }

  /** Android 14: el shortService se acabó (~3 min). */
  override fun onTimeout(startId: Int) {
    stopNow()
  }

  /** Android 15+: misma señal con el tipo de servicio. */
  override fun onTimeout(startId: Int, fgsType: Int) {
    stopNow()
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  private fun stopNow() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  private fun buildNotification(title: String, body: String): Notification {
    // El mismo ícono de las notificaciones de expo-notifications (app.json); si no está, el de la app
    val icon = resources.getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (manager.getNotificationChannel(CHANNEL_ID) == null) {
        manager.createNotificationChannel(
          NotificationChannel(CHANNEL_ID, "Envío de notas de voz", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Aparece mientras se envía una nota de voz del widget"
            setShowBadge(false)
          }
        )
      }
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this).setPriority(Notification.PRIORITY_LOW)
    }

    return builder
      .setSmallIcon(icon)
      .setColor(Color.parseColor("#22c55e"))
      .setContentTitle(title)
      .setContentText(body)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setProgress(0, 0, true)
      .build()
  }
}
