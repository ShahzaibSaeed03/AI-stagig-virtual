import { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  bg: '#F6F3EE',
  card: '#FFFFFF',
  ink: '#1C1917',
  muted: '#6F675E',
  line: '#E7E1D8',
  green: '#1F4D3A',
  danger: '#9F2D2D',
  dangerBg: '#F8E8E4',
};

export function Screen({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  return <SafeAreaView style={[styles.screen, scroll ? undefined : { flex: 1 }]}>{children}</SafeAreaView>;
}

export function Title({ children, subtitle }: { children: string; subtitle?: string }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={styles.title}>{children}</Text>
      {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
    </View>
  );
}

export function Button({ label, onPress, disabled, tone = 'solid' }: { label: string; onPress: () => void; disabled?: boolean; tone?: 'solid' | 'ghost' }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.button, tone === 'ghost' && styles.ghost, disabled && { opacity: 0.5 }]}>
      <Text style={[styles.buttonText, tone === 'ghost' && { color: colors.green }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, ...props }: { label: string; error?: string } & ComponentProps<typeof TextInput>) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={styles.input} {...props} />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const body = <View style={[styles.card, style]}>{children}</View>;
  if (!onPress) return body;
  return <Pressable onPress={onPress}>{body}</Pressable>;
}

export function Choice({ label, detail, selected, onPress }: { label: string; detail?: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceOn]}>
      <Text style={styles.choiceLabel}>{label}</Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
    </Pressable>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.choiceLabel}>{title}</Text>
      <Text style={styles.muted}>{body}</Text>
      {action}
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} tone="ghost" /> : null}
    </View>
  );
}

export function Skeleton({ height = 88 }: { height?: number }) {
  return <View style={[styles.card, { height, backgroundColor: '#EFEAE3' }]} />;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={colors.green} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20 },
  title: { fontSize: 34, color: colors.ink, fontFamily: 'Georgia', letterSpacing: -0.6 },
  muted: { color: colors.muted, marginTop: 4, fontSize: 15, lineHeight: 21 },
  label: { marginBottom: 6, color: colors.ink, fontSize: 14 },
  input: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  button: { backgroundColor: colors.green, borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.green },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '600' },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 16, marginBottom: 12 },
  choice: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 10 },
  choiceOn: { borderColor: colors.green, backgroundColor: '#F3F7F4' },
  choiceLabel: { fontSize: 16, color: colors.ink, fontWeight: '600' },
  empty: { paddingVertical: 28, gap: 8 },
  errorBox: { backgroundColor: colors.dangerBg, borderRadius: 16, padding: 14, marginBottom: 12 },
  errorText: { color: colors.danger, marginTop: 6 },
});
