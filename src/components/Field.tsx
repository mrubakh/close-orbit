import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radius, type } from '../theme';

export function Field({ label, value, onChange, placeholder, keyboard, multiline }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboard?: 'default' | 'phone-pad' | 'email-address' | 'numbers-and-punctuation' | 'url'; multiline?: boolean }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        keyboardType={keyboard}
        autoCapitalize={keyboard === 'email-address' || keyboard === 'url' ? 'none' : 'sentences'}
        autoCorrect={keyboard === 'email-address' || keyboard === 'url' ? false : undefined}
        multiline={multiline}
        accessibilityLabel={label}
        style={[styles.input, multiline && { minHeight: 70, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { marginTop: 6, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
});
