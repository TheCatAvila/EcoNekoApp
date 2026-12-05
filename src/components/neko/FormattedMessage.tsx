import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

/** Negritas (**texto**) dentro de una línea. */
function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <Text key={index} className="font-semibold text-neutral-900">
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
}

/**
 * Formateador liviano de las respuestas de NekoAI (sin librerías):
 * párrafos, negritas, listas con viñetas, listas numeradas y títulos cortos (###).
 */
export default function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  const text = 'text-[15px] leading-6 text-neutral-800';

  return (
    <View className="gap-2">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return null;

        const heading = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (heading) {
          return (
            <Text key={idx} selectable className={`${text} pt-1 font-bold text-neutral-900`}>
              {renderInline(heading[1])}
            </Text>
          );
        }

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <View key={idx} className="flex-row items-start gap-2.5 pl-1">
              <View className="mt-[9px] h-1.5 w-1.5 rounded-full bg-neutral-400" />
              <Text selectable className={`flex-1 ${text}`}>
                {renderInline(trimmed.replace(/^[-*•]\s+/, ''))}
              </Text>
            </View>
          );
        }

        const numbered = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
        if (numbered) {
          return (
            <View key={idx} className="flex-row items-start gap-2.5 pl-1">
              <Text className={`min-w-[20px] font-semibold text-neutral-500 ${text}`}>{numbered[1]}.</Text>
              <Text selectable className={`flex-1 ${text}`}>
                {renderInline(numbered[2])}
              </Text>
            </View>
          );
        }

        return (
          <Text key={idx} selectable className={text}>
            {renderInline(line)}
          </Text>
        );
      })}
    </View>
  );
}
