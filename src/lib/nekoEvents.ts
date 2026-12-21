// src/lib/nekoEvents.ts
/*
 * Eventos de Neko (el asistente flotante). Viven aquí, y no en un componente, para que los servicios puedan
 * avisar sin depender de React: "¡listo!" al confirmar un borrador o cuando NekoAI deja uno nuevo.
 * Equivale a src/lib/nekoEvents.ts de la web (allá con window.dispatchEvent; aquí con el bus de src/lib/events).
 */
import { emitAppEvent } from './events';

/** Algo salió bien: Neko hace "ok" unos segundos. */
export const NEKO_OK_EVENT = 'econeko:neko-ok';

export const notifyNekoOk = () => emitAppEvent(NEKO_OK_EVENT);
