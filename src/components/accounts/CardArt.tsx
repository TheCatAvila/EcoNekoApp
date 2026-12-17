import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { assetUrl, isLight, NEUTRAL_CARD_COLOR, shade } from '../../lib/assets';
import { Gradient } from '../ui/Gradient';
import BankLogo from './BankLogo';

export interface CardArtData {
  /** Alias de la tarjeta ("Física", "Adicional") o nombre de la cuenta. */
  name: string;
  cardTypeName?: string | null; // Credit | Debit | Prepaid
  brandName?: string | null; // Visa | Mastercard | Amex | Unknown
  lastFourDigits?: string | null;
  /** Imagen real del catálogo; sin ella se dibuja el diseño del banco. */
  imageUrl?: string | null;
  productName?: string | null;
}

type Size = 'lg' | 'md' | 'sm';

interface Props {
  card: CardArtData;
  bankName?: string | null;
  bankColor?: string | null;
  bankLogoUrl?: string | null;
  /** lg: protagonista del tile · md: selector · sm: miniatura */
  size?: Size;
  className?: string;
}

/** Proporción de una tarjeta real (85,6 × 54 mm). */
export const CARD_RATIO = 1.586;

const TYPE_LABEL: Record<string, string> = { Credit: 'Crédito', Debit: 'Débito', Prepaid: 'Prepago' };

/** Nombre de la red como texto (no se dibujan los logos de las marcas). */
function NetworkMark({ brand, size, color }: { brand?: string | null; size: Size; color: string }) {
  if (!brand || brand === 'Unknown') return null;
  const text = brand === 'Amex' ? 'AMEX' : brand === 'Visa' ? 'VISA' : brand;
  const fontSize = size === 'lg' ? 16 : size === 'md' ? 13 : 7;
  return (
    <Text style={{ fontSize, color, fontStyle: brand === 'Visa' ? 'italic' : 'normal', opacity: 0.9 }} className="font-black">
      {text}
    </Text>
  );
}

function Chip({ size }: { size: Size }) {
  const w = size === 'lg' ? 38 : size === 'md' ? 30 : 12;
  return (
    <Svg width={w} height={w * 0.75} viewBox="0 0 40 30">
      <Defs>
        <SvgGradient id="chipGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#f6e27a" />
          <Stop offset="0.5" stopColor="#d9b44a" />
          <Stop offset="1" stopColor="#b8902d" />
        </SvgGradient>
      </Defs>
      <Rect x="0.5" y="0.5" width="39" height="29" rx="6" fill="url(#chipGold)" />
      <Path
        d="M0 10h13M0 20h13M27 10h13M27 20h13M13 0v30M27 0v30M13 15h14"
        stroke="#8a6a1f"
        strokeOpacity={0.55}
        strokeWidth={1.2}
        fill="none"
      />
    </Svg>
  );
}

/**
 * El "plástico": imagen real del catálogo si existe; si no (o si no carga), un diseño con el color y el logo
 * del banco. Siempre en proporción de tarjeta.
 */
export default function CardArt({ card, bankName, bankColor, bankLogoUrl, size = 'lg', className = '' }: Props) {
  const [imageFailed, setImageFailed] = useState(false);
  const src = assetUrl(card.imageUrl);
  const radius = size === 'sm' ? 6 : size === 'md' ? 12 : 16;
  const label = [card.productName ?? card.name, card.lastFourDigits ? `terminada en ${card.lastFourDigits}` : null]
    .filter(Boolean)
    .join(', ');
  const shadow =
    size === 'sm'
      ? { elevation: 1 }
      : { elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 8 } };

  if (src && !imageFailed) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={[{ aspectRatio: CARD_RATIO, borderRadius: radius }, shadow]}
        className={`w-full overflow-hidden bg-neutral-200 ${className}`}
      >
        <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" onError={() => setImageFailed(true)} />
        {!!card.lastFourDigits && size !== 'sm' && (
          <Text
            style={{
              position: 'absolute',
              left: '7%',
              bottom: '9%',
              fontSize: size === 'lg' ? 14 : 12,
              textShadowColor: 'rgba(0,0,0,0.8)',
              textShadowRadius: 3,
            }}
            className="font-bold text-white"
          >
            •••• {card.lastFourDigits}
          </Text>
        )}
      </View>
    );
  }

  // Diseño generado: crédito más profundo, débito y prepago más luminosos
  const base = bankColor || NEUTRAL_CARD_COLOR;
  const isCredit = card.cardTypeName === 'Credit';
  const from = isCredit ? shade(base, -0.15) : shade(base, 0.08);
  const to = isCredit ? shade(base, -0.6) : shade(base, -0.35);
  const textColor = isLight(from) ? '#171717' : '#ffffff';

  if (size === 'sm') {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={[{ aspectRatio: CARD_RATIO, borderRadius: radius }, shadow]}
        className={`w-full overflow-hidden ${className}`}
      >
        <Gradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
          <View style={{ position: 'absolute', left: '10%', top: '38%' }}>
            <Chip size="sm" />
          </View>
          <View style={{ position: 'absolute', right: '8%', bottom: '8%' }}>
            <NetworkMark brand={card.brandName} size="sm" color={textColor} />
          </View>
        </Gradient>
      </View>
    );
  }

  const isLg = size === 'lg';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[{ aspectRatio: CARD_RATIO, borderRadius: radius }, shadow]}
      className={`w-full overflow-hidden ${className}`}
    >
      <Gradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
        {/* Textura: dos círculos de luz */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', right: '-18%', top: '-45%', width: '75%', aspectRatio: 1, borderRadius: 9999 }}
          className="bg-white/10"
        />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', right: '-2%', top: '35%', width: '45%', aspectRatio: 1, borderRadius: 9999 }}
          className="bg-white/5"
        />

        <View style={{ flex: 1, padding: isLg ? 18 : 12, justifyContent: 'space-between' }}>
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-2">
              {!!bankName && (
                <BankLogo bankName={bankName} logoUrl={bankLogoUrl} color={base} size={isLg ? 30 : 22} onColor />
              )}
              <Text numberOfLines={1} style={{ color: textColor, fontSize: isLg ? 14 : 11 }} className="flex-1 font-bold">
                {bankName}
              </Text>
            </View>
            {!!card.cardTypeName && (
              <Text
                style={{ color: textColor, fontSize: isLg ? 10 : 8, letterSpacing: 1.5, opacity: 0.7 }}
                className="font-bold uppercase"
              >
                {TYPE_LABEL[card.cardTypeName] ?? card.cardTypeName}
              </Text>
            )}
          </View>

          <Chip size={size} />

          <View className="flex-row items-end justify-between gap-2">
            <View className="flex-1">
              <Text numberOfLines={1} style={{ color: textColor, fontSize: isLg ? 12 : 10, opacity: 0.9 }} className="font-bold">
                {card.productName ?? card.name}
              </Text>
              <Text style={{ color: textColor, fontSize: isLg ? 16 : 12, letterSpacing: 2 }} className="font-bold">
                {card.lastFourDigits ? `•••• ${card.lastFourDigits}` : '•••• ••••'}
              </Text>
            </View>
            <NetworkMark brand={card.brandName} size={size} color={textColor} />
          </View>
        </View>
      </Gradient>
    </View>
  );
}
