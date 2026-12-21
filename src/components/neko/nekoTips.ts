/*
 * Textos de NekoAI por página (etapa 6a): el tip del encabezado, los consejos de la burbuja del
 * gato y las preguntas sugeridas del panel. Base para el futuro asistente "tipo clip".
 * En el teléfono los documentos se suben (no se arrastran): los banners lo dicen así.
 */

export interface PageTips {
  /** Banner bajo el encabezado de la página (se puede cerrar). */
  banner: string;
  /** Consejos que el gato muestra en su burbuja, de a uno. */
  bubbles: string[];
  /** Preguntas sugeridas en el panel abierto desde esta página. */
  prompts: string[];
}

const GENERIC: PageTips = {
  banner: 'Sube tu estado de cuenta, cartola o boleta y NekoAI lo registra por ti.',
  bubbles: [
    'Puedo leer tus estados de cuenta, cartolas y boletas. Súbelos desde el chat.',
    'Dime "anota un café de $3.500 con débito" y lo dejo listo para confirmar.',
    '¿Te equivocaste en un gasto? Pídeme que lo corrija o lo elimine.',
  ],
  prompts: ['¿Cómo va mi mes?', 'Anota un café de $3.500 con débito', '¿Qué tengo que pagar esta semana?'],
};

export const PAGE_TIPS: Record<string, PageTips> = {
  '/dashboard': {
    banner: 'Sube tu estado de cuenta o cartola y NekoAI registra los movimientos por ti.',
    bubbles: [
      '¿Quieres saber cuánto puedes gastar hoy? Pregúntame.',
      'Si me pasas la cartola del banco, te muestro en qué se fue tu plata este mes.',
      GENERIC.bubbles[1],
    ],
    prompts: ['¿Cómo va mi mes?', '¿Cuánto puedo gastar hoy?', '¿Qué tengo que pagar esta semana?'],
  },
  '/egresos': {
    banner: '¿Tienes la boleta o el estado de cuenta? Súbelo y NekoAI anota los gastos con su categoría.',
    bubbles: [
      'Sácale una foto a la boleta y mándamela por el chat: la anoto con su categoría.',
      'Puedo anotar varios gastos de una: "un café de 3500 y un almuerzo de 8000 con débito".',
      '¿Un gasto quedó mal? Dime "corrige el último gasto, eran $12.990".',
    ],
    prompts: ['¿En qué gasté más este mes?', 'Anota un almuerzo de $8.000 con débito', 'Borra el último gasto que anoté'],
  },
  '/ingresos': {
    banner: 'Sube tu liquidación de sueldo y NekoAI registra el ingreso en tu cuenta.',
    bubbles: [
      'Pásame tu liquidación de sueldo y registro el líquido en tu cuenta.',
      'Dime "me llegó el sueldo, 1.200.000 en la cuenta corriente" y queda listo.',
    ],
    prompts: ['¿Cuánto he recibido este mes?', 'Me llegó el sueldo', '¿Qué ingresos me faltan por recibir?'],
  },
  '/tarjetas': {
    banner: 'Sube el estado de cuenta en PDF: NekoAI crea la tarjeta si no existe, registra el mes y concilia tus cuotas.',
    bubbles: [
      'Mándame el PDF del estado de cuenta por el chat: si la tarjeta no existe, la creo.',
      'Puedo leer varios estados de cuenta a la vez (hasta 3) y confirmarlos todos juntos.',
      '¿Qué tarjeta conviene pagar primero? Pregúntame.',
    ],
    prompts: ['¿Qué tarjeta debo priorizar pagar?', '¿Cuánto debo pagar este mes en tarjetas?', 'Pagué la tarjeta'],
  },
  '/compromisos': {
    banner: 'Tus suscripciones, cuentas, arriendo, cuotas y cheques en un solo lugar. Lo que pagas desde una cuenta se aparta de lo que te queda.',
    bubbles: [
      'Si ya pagaste algo, toca "Ya lo pagué" y lo saco de lo apartado.',
      'Lo que se cobra en tu tarjeta se marca solo cuando subes su estado de cuenta.',
      'Dime "pago $250.000 de arriendo el 5 de cada mes" y lo dejo listo.',
    ],
    prompts: ['¿Qué tengo que pagar esta semana?', '¿Cuánto suman mis suscripciones?', 'Agrega mi arriendo'],
  },
  '/cheques': {
    banner: 'Una foto o listado de cheques basta: NekoAI los registra todos de una vez.',
    bubbles: [
      'Si tienes un listado o foto de cheques, mándamelo por el chat y los registro todos.',
      'Dime "me pasaron un cheque de $150.000 para el 15" y lo dejo listo.',
    ],
    prompts: ['¿Qué cheques vencen este mes?', 'Me pasaron un cheque', '¿Cuánto tengo comprometido en cheques?'],
  },
  // v2 (etapa 5): guía y hábito
  '/cierre': {
    banner: 'Cerrar el periodo toma 2 minutos: juntamos tus saldos y estados de cuenta y te muestro cuánto ganaste, gastaste y en qué.',
    bubbles: [
      'Puedes saltar cualquier paso: el resumen igual sale, solo que como estimación.',
      'Súbeme tu estado de cuenta o tu cartola en NekoAI y los leo por ti.',
      '¿No sabes dónde está la cartola? Toca "¿Dónde encuentro esto?".',
    ],
    prompts: ['¿En qué gasté más este periodo?', '¿Cómo me fue comparado con el periodo anterior?', '¿Dónde bajo mi cartola?'],
  },
  '/revision': {
    banner: 'Un minuto a la semana basta: deja tus cuentas igual que tu banco y confirma lo que ya pagaste.',
    bubbles: [
      'Una captura de la app de tu banco sirve para actualizar el saldo: súbela en "Actualizar".',
      '"No lo vimos" significa que esperábamos un cobro en tu tarjeta y no apareció en el estado de cuenta.',
      'Puedes cambiar el día de tu revisión al final de esta página.',
    ],
    prompts: ['¿Qué tengo que pagar esta semana?', '¿Cuánto me queda hasta mi sueldo?', 'Actualiza mi saldo'],
  },
};

export const tipsFor = (pathname: string): PageTips => PAGE_TIPS[pathname] ?? GENERIC;

/** Preguntas de la pantalla de bienvenida de /asistente (las de siempre). */
export const QUICK_QUESTIONS = [
  '¿Cuánto he gastado hoy?',
  'Anota un café de $3.500 con débito',
  '¿En qué he gastado más este mes?',
  '¿Me alcanza mi liquidez para cubrir lo facturado este mes?',
  '¿Cuál es mi tarjeta con mayor deuda acumulada?',
  'Dame un plan de 3 pasos para bajar mi cupo utilizado',
  '¿Qué gastos hormiga o suscripciones debería revisar?',
];

/* ───────────── Neko flotante: consejos random (capa 3, prioridad baja) ───────────── */

/** Qué hace el botón de un consejo random. En la app se suma 'voice': abre la nota de voz. */
export type RandomTipAction =
  | { type: 'chat'; prompt?: string }
  | { type: 'route'; to: string }
  | { type: 'upload' }
  | { type: 'call' }
  | { type: 'voice' };

export interface RandomTip {
  id: string;
  /** Máximo 110 caracteres. */
  text: string;
  pose: 'talking' | 'pointing' | 'ok' | 'listening' | 'thinking';
  cta?: { label: string; action: RandomTipAction };
}

/**
 * Los mismos de la web (voz de EcoNeko v2: chilena natural, directa y con un toque de sarcasmo).
 * Los de audio abren la nota de voz en vez del chat.
 */
export const RANDOM_TIPS: RandomTip[] = [
  // Notas de voz y chat
  { id: 'r-audio-pan', text: '¿Compraste pan? Mándame un audio de 5 segundos y te dejo el borrador listo.', pose: 'listening', cta: { label: 'Grabar audio', action: { type: 'voice' } } },
  { id: 'r-alcanza-viernes', text: "Pregúntame '¿me alcanza para salir el viernes?' y te respondo con tus números reales.", pose: 'talking', cta: { label: 'Preguntar', action: { type: 'chat', prompt: '¿Me alcanza para salir el viernes?' } } },
  { id: 'r-tu-ok', text: 'Tranquilo, nunca guardo nada sin tu OK. Yo anoto, tú confirmas.', pose: 'ok' },
  { id: 'r-varios-gastos', text: "Dime 'un café de 3.500 y un almuerzo de 8.000 con débito' y anoto los dos de una.", pose: 'talking', cta: { label: 'Probar', action: { type: 'voice' } } },
  { id: 'r-corregir', text: "¿Anotaste mal un gasto? Dime 'corrige el último, eran $12.990' y lo arreglo.", pose: 'talking' },
  { id: 'r-llamada', text: '¿Manejando o con las manos ocupadas? Llámame y me cuentas en qué gastaste.', pose: 'listening', cta: { label: 'Llamar', action: { type: 'call' } } },
  { id: 'r-gasto-hoy', text: '¿Cuánto llevas gastado hoy? Pregúntamelo y te lo digo al tiro.', pose: 'talking', cta: { label: 'Preguntar', action: { type: 'chat', prompt: '¿Cuánto he gastado hoy?' } } },

  // Modelo v2: fotos de saldo, capturas y compromisos
  { id: 'r-captura-saldo', text: '¿Te da lata subir PDF? Mándame una captura del saldo de tu banco y listo.', pose: 'pointing', cta: { label: 'Subir captura', action: { type: 'upload' } } },
  { id: 'r-traspasos', text: 'Tus traspasos entre cuentas propias no inflan tus gastos. Me encargo yo.', pose: 'ok' },
  { id: 'r-saldo-manda', text: 'En EcoNeko no cuadras nada: el saldo de tu banco manda.', pose: 'talking' },
  { id: 'r-ya-pague', text: "¿Ya pagaste el arriendo o la luz? Dime 'ya pagué' por voz y lo marco al tiro.", pose: 'listening', cta: { label: 'Decírselo', action: { type: 'voice' } } },
  { id: 'r-compromisos', text: 'Arriendo, luz, Netflix: anótalos en Compromisos y los aparto de lo que te queda.', pose: 'pointing', cta: { label: 'Ver compromisos', action: { type: 'route', to: '/compromisos' } } },
  { id: 'r-cartola', text: 'Pásame la cartola del mes y te muestro en qué se fue la plata. Sin planillas.', pose: 'pointing', cta: { label: 'Subir cartola', action: { type: 'upload' } } },
  { id: 'r-estado-cuenta', text: 'Con el estado de cuenta de la tarjeta veo tus cuotas de los próximos meses.', pose: 'thinking', cta: { label: 'Subir PDF', action: { type: 'upload' } } },
  { id: 'r-saldo-viejo', text: 'Un saldo de hace tres semanas es pura fe. Actualízalo y mi número se pone serio.', pose: 'pointing', cta: { label: 'Ir a cuentas', action: { type: 'route', to: '/tarjetas' } } },

  // Humor financiero y personalidad felina
  { id: 'r-cuotas', text: 'Esas 12 cuotas sin interés igual se descuentan de tus próximos sueldos. Ojo ahí.', pose: 'thinking' },
  { id: 'r-revision', text: 'Dos minutos de revisión semanal valen más que tres horas de planilla Excel.', pose: 'pointing', cta: { label: 'Revisar', action: { type: 'route', to: '/revision' } } },
  { id: 'r-ahorro', text: 'El ahorro suma a tu patrimonio, pero no se toca para gastar. Bien cuidado.', pose: 'ok' },
  { id: 'r-hormiga', text: 'Los gastos hormiga no muerden, pero se comen el sueldo igual. ¿Los revisamos?', pose: 'thinking', cta: { label: 'Revisar', action: { type: 'chat', prompt: '¿Qué gastos hormiga o suscripciones debería revisar?' } } },
  { id: 'r-cupo', text: 'El cupo de la tarjeta no es plata tuya: es lo que el banco te presta. Ojo.', pose: 'talking' },
  { id: 'r-gato-suerte', text: 'Soy gato de la suerte, pero la suerte ayuda más con los gastos anotados.', pose: 'ok' },
  { id: 'r-suscripciones', text: '¿Cuántas suscripciones pagas sin usar? Pregúntame y las sumamos.', pose: 'thinking', cta: { label: 'Preguntar', action: { type: 'chat', prompt: '¿Cuánto suman mis suscripciones?' } } },
  { id: 'r-antes-sueldo', text: 'Llegar a fin de mes no es magia: es saber cuánto puedes gastar al día.', pose: 'talking', cta: { label: 'Ver mi día', action: { type: 'route', to: '/dashboard' } } },
];
