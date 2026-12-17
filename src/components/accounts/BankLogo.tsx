import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { Banknote, PiggyBank, Wallet } from 'lucide-react-native';
import { assetUrl, isLight, isSvg, NEUTRAL_CARD_COLOR } from '../../lib/assets';
import { colors } from '../ui/theme';

interface Props {
  bankName?: string | null;
  logoUrl?: string | null;
  color?: string | null;
  /** Tipo de cuenta: sin banco, efectivo y ahorro muestran su ícono. */
  typeName?: string;
  size?: number;
  /** Sobre el diseño generado de una tarjeta: iniciales en un recuadro translúcido. */
  onColor?: boolean;
}

/** "Banco de Chile" → "BC"; "Banco Santander" → "S"; "BancoEstado" → "BE"; "Mercado Pago" → "MP". */
export const bankInitials = (name: string) => {
  const words = name
    .replace(/\(.*?\)/g, '')
    .replace(/^banco\s+(?!de\b)/i, '')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !/^(de|del|la|el|los)$/i.test(w));
  if (words.length === 0) return name.slice(0, 1).toUpperCase();
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const caps = words[0].match(/[A-ZÁÉÍÓÚÑ]/g) ?? [];
  return caps.length >= 2 ? caps.slice(0, 2).join('') : words[0][0].toUpperCase();
};

/**
 * Logo del banco o institución. Si la imagen no existe (aún no se sube) o no carga, muestra las iniciales
 * sobre el color de la marca, para que nunca quede un hueco.
 */
export default function BankLogo({ bankName, logoUrl, color, typeName, size = 40, onColor = false }: Props) {
  const [failed, setFailed] = useState(false);
  const src = assetUrl(logoUrl);
  const radius = size * 0.28;
  const box = { width: size, height: size, borderRadius: radius };

  if (!bankName) {
    const Icon = typeName === 'Cash' ? Banknote : typeName === 'Savings' ? PiggyBank : Wallet;
    const tone =
      typeName === 'Cash'
        ? { bg: '#fef3c7', fg: '#d97706' }
        : typeName === 'Savings'
          ? { bg: '#e0f2fe', fg: colors.sky700 }
          : { bg: colors.neutral100, fg: colors.neutral500 };
    return (
      <View style={[box, { backgroundColor: tone.bg }]} className="items-center justify-center">
        <Icon size={size * 0.5} color={tone.fg} />
      </View>
    );
  }

  if (src && !failed) {
    const inner = size * 0.78;
    return (
      <View style={box} className="items-center justify-center overflow-hidden border border-neutral-100 bg-white">
        {isSvg(src) ? (
          <SvgUri uri={src} width={inner} height={inner} onError={() => setFailed(true)} />
        ) : (
          <Image
            source={{ uri: src }}
            style={{ width: inner, height: inner }}
            resizeMode="contain"
            onError={() => setFailed(true)}
            accessibilityLabel={bankName}
          />
        )}
      </View>
    );
  }

  const bg = color || NEUTRAL_CARD_COLOR;
  const textColor = onColor || !isLight(bg) ? colors.white : colors.neutral900;
  return (
    <View
      style={[
        box,
        onColor
          ? { backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }
          : { backgroundColor: bg },
      ]}
      className="items-center justify-center"
      accessibilityLabel={bankName}
    >
      <Text style={{ fontSize: size * 0.36, color: textColor }} className="font-black">
        {bankInitials(bankName)}
      </Text>
    </View>
  );
}
