import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { colors } from '../ui/theme';

/** Fila de filtros tipo "chip" con contador (Todos · Variables · Cuotas y suscripciones). */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  counts,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  counts?: Partial<Record<T, number>>;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
      {options.map((f) => {
        const active = value === f.key;
        return (
          <Pressable
            key={f.key}
            onPress={() => onChange(f.key)}
            accessibilityState={{ selected: active }}
            className={`flex-row items-center gap-1.5 rounded-xl px-4 py-2 ${
              active ? 'bg-neutral-900' : 'border border-neutral-100 bg-white'
            }`}
          >
            <Text className={`text-sm font-bold ${active ? 'text-white' : 'text-neutral-500'}`}>{f.label}</Text>
            {counts?.[f.key] != null && <Text className="text-[11px] text-neutral-400">{counts[f.key]}</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Cuadro de búsqueda con lupa y botón para limpiar. */
export function SearchField({
  value,
  onChange,
  placeholder = 'Buscar…',
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
}) {
  return (
    <View className="flex-row items-center rounded-xl border border-neutral-100 bg-white pl-3">
      <Search size={16} color={colors.neutral400} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.neutral400}
        accessibilityLabel={label}
        returnKeyType="search"
        className="flex-1 px-2 py-2.5 text-sm text-neutral-900"
      />
      {!!value && (
        <Pressable onPress={() => onChange('')} accessibilityLabel="Limpiar búsqueda" hitSlop={6} className="p-2.5">
          <X size={14} color={colors.neutral400} />
        </Pressable>
      )}
    </View>
  );
}
