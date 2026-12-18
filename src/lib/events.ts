// src/lib/events.ts
// En la web los avisos entre partes de la app usaban window.dispatchEvent / addEventListener
// (ej: "cambiaron los borradores", "se gastaron créditos"). En React Native no hay window:
// este bus hace lo mismo con los mismos nombres de evento.

/** `detail` equivale al detail de un CustomEvent (ej: el saldo que devolvió un 402). */
type Listener = (detail?: unknown) => void;

const listeners = new Map<string, Set<Listener>>();

/** Avisa a todos los que escuchan `name` (equivale a window.dispatchEvent(new Event(name)) o CustomEvent con detail). */
export function emitAppEvent(name: string, detail?: unknown) {
  listeners.get(name)?.forEach((listener) => {
    try {
      listener(detail);
    } catch (err) {
      if (__DEV__) console.warn(`[EcoNeko] listener de ${name} falló:`, err);
    }
  });
}

/** Escucha `name`. Devuelve la función para dejar de escuchar (úsala en el cleanup del useEffect). */
export function onAppEvent(name: string, listener: Listener): () => void {
  let set = listeners.get(name);
  if (!set) {
    set = new Set();
    listeners.set(name, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
  };
}

/** Escucha varios eventos con el mismo listener. */
export function onAppEvents(names: string[], listener: Listener): () => void {
  const offs = names.map((name) => onAppEvent(name, listener));
  return () => offs.forEach((off) => off());
}
