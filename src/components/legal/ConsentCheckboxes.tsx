import { Linking, Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { CONSENT_DEFINITIONS, LEGAL_OWNER, LEGAL_ROUTES } from '../../lib/legal';
import type { ConsentChoices, ConsentDefinition } from '../../types/consent';
import { colors } from '../ui/theme';

export const CONSENT_REQUIRED_MESSAGE = 'Debes aceptar los Términos y la Política de Privacidad para continuar.';

/** Los documentos legales viven en la web: se abren en el navegador (así no se pierde lo escrito). */
export const openLegalDocument = (route: string) =>
  Linking.openURL(`${LEGAL_OWNER.website.replace(/\/+$/, '')}${route}`).catch(() => undefined);

function LegalLink({ route, children }: { route: string; children: string }) {
  return (
    <Text
      onPress={() => openLegalDocument(route)}
      accessibilityRole="link"
      className="font-bold text-neutral-900 underline"
    >
      {children}
    </Text>
  );
}

/** Texto de cada check. 'terms' lleva los links a los documentos. */
function ConsentLabel({ definition }: { definition: ConsentDefinition }) {
  if (definition.label === 'terms') {
    return (
      <>
        Acepto los <LegalLink route={LEGAL_ROUTES.terms}>Términos y Condiciones</LegalLink> y la{' '}
        <LegalLink route={LEGAL_ROUTES.privacy}>Política de Privacidad</LegalLink> de EcoNeko.
      </>
    );
  }
  return <>{definition.label}</>;
}

interface Props {
  value: ConsentChoices;
  onChange: (value: ConsentChoices) => void;
  /** Error de los obligatorios (ej: intentó continuar sin marcarlos). Se muestra bajo el primero sin marcar. */
  error?: string;
  disabled?: boolean;
}

/**
 * Checks de consentimiento (igual que la web). Muestra lo que defina CONSENT_DEFINITIONS (src/lib/legal.ts),
 * así que agregar uno nuevo no requiere tocar este componente ni las pantallas que lo usan.
 * Nunca vienen marcados por defecto: aceptar es una acción del usuario.
 */
export default function ConsentCheckboxes({ value, onChange, error, disabled = false }: Props) {
  const hasOptional = CONSENT_DEFINITIONS.some((d) => !d.required);
  const firstMissing = CONSENT_DEFINITIONS.find((d) => d.required && !value[d.purpose]);

  return (
    <View className={`gap-3 ${disabled ? 'opacity-60' : ''}`}>
      {CONSENT_DEFINITIONS.map((definition) => {
        const checked = !!value[definition.purpose];
        const showError = !!error && firstMissing?.purpose === definition.purpose;
        return (
          <View key={definition.purpose}>
            <View className="flex-row items-start gap-3">
              <Pressable
                disabled={disabled}
                onPress={() => onChange({ ...value, [definition.purpose]: !checked })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled }}
                hitSlop={10}
                className={`mt-0.5 h-5 w-5 items-center justify-center rounded border ${
                  checked ? 'border-red-500 bg-red-500' : showError ? 'border-red-400 bg-white' : 'border-neutral-300 bg-white'
                }`}
              >
                {checked && <Check size={14} color={colors.white} strokeWidth={3} />}
              </Pressable>
              <Text
                onPress={disabled ? undefined : () => onChange({ ...value, [definition.purpose]: !checked })}
                className="flex-1 text-sm leading-relaxed text-neutral-600"
              >
                <ConsentLabel definition={definition} />
                {hasOptional && !definition.required && <Text className="text-neutral-400"> (opcional)</Text>}
              </Text>
            </View>
            {showError && <Text className="mt-1.5 pl-8 text-xs text-red-600">{error}</Text>}
          </View>
        );
      })}
    </View>
  );
}
