import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { font, ink, lime, useMapTheme } from "./map/theme";

export type IconName = React.ComponentProps<typeof Ionicons>["name"];

export function Brand({
  inverse = false,
  compact = false,
}: {
  inverse?: boolean;
  compact?: boolean;
}) {
  const { colors: c } = useMapTheme();
  return (
    <View style={[ui.row, { gap: 9 }]}>
      <View
        style={{
          backgroundColor: lime,
          width: 36,
          height: 36,
          borderRadius: 13,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="navigate" size={23} color={ink} />
      </View>
      {!compact && (
        <Text
          maxFontSizeMultiplier={1.15}
          style={{
            fontFamily: font.display,
            fontSize: 21,
            letterSpacing: -1.1,
            color: inverse ? "#fff" : c.text,
          }}
        >
          PedroMaps
        </Text>
      )}
    </View>
  );
}

export function Screen({
  children,
  title,
  action,
}: {
  children: React.ReactNode;
  title?: string;
  action?: React.ReactNode;
}) {
  const { colors: c, mode } = useMapTheme();
  const focused = useIsFocused();
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      {focused && <StatusBar style={mode === "dark" ? "light" : "dark"} />}
      {!!title && (
        <View
          style={[
            ui.row,
            {
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: 20,
              justifyContent: "space-between",
            },
          ]}
        >
          <Text accessibilityRole="header" style={[ui.title, { color: c.text, flexShrink: 1 }]}>
            {title}
          </Text>
          {action}
        </View>
      )}
      {children}
    </SafeAreaView>
  );
}

export function Action({
  label,
  icon,
  onPress,
  secondary,
  disabled,
  loading,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors: c } = useMapTheme();
  const color = secondary ? c.text : ink;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled || loading}
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        ui.row,
        {
          minHeight: 52,
          borderRadius: 18,
          backgroundColor: secondary ? c.background : lime,
          justifyContent: "center",
          paddingHorizontal: 10,
          paddingVertical: 10,
          opacity: disabled ? 0.55 : 1,
          gap: 8,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : icon ? (
        <Ionicons name={icon} color={color} size={20} />
      ) : null}
      <Text
        style={{ color, fontFamily: font.bold, fontSize: 15, letterSpacing: -0.3, flexShrink: 1 }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function StateMessage({
  icon,
  title,
  detail,
  retry,
  loading,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  retry?: () => void;
  loading?: boolean;
}) {
  const { colors: c } = useMapTheme();
  if (loading) return <ActivityIndicator style={{ padding: 52 }} size="large" color={c.primary} />;
  return (
    <View style={{ alignItems: "center", padding: 28, gap: 12 }}>
      <View style={[ui.icon, { backgroundColor: c.tint, width: 62, height: 62, borderRadius: 23 }]}>
        <Ionicons name={icon} size={30} color={c.primary} />
      </View>
      <Text style={[ui.heading, { color: c.text, textAlign: "center" }]}>{title}</Text>
      {!!detail && <Text style={[ui.body, { color: c.muted, textAlign: "center" }]}>{detail}</Text>}
      {retry && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={retry}
          style={[ui.row, { minHeight: 44 }]}
        >
          <Ionicons name="refresh" color={c.primary} size={18} />
          <Text style={[ui.link, { color: c.primary }]}>Actualizar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function Field({
  label,
  error,
  accessory,
  ...input
}: { label: string; error?: string; accessory?: React.ReactNode } & TextInputProps) {
  const { colors: c } = useMapTheme();
  return (
    <View style={{ gap: 7 }}>
      <Text style={[ui.link, { color: c.text }]}>{label}</Text>
      <View
        style={[
          ui.row,
          {
            borderRadius: 16,
            paddingHorizontal: 15,
            backgroundColor: c.background,
            borderWidth: 1,
            borderColor: error ? c.danger : c.border,
          },
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          selectionColor={c.primary}
          {...input}
          style={{ flex: 1, minHeight: 52, fontFamily: font.body, color: c.text, fontSize: 15 }}
        />
        {accessory}
      </View>
      {!!error && <Text style={[ui.small, { color: c.danger }]}>{error}</Text>}
    </View>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  stack: { paddingHorizontal: 18, paddingBottom: 24, gap: 14 },
  title: { fontFamily: font.display, fontSize: 31, letterSpacing: -1.3 },
  heading: { fontFamily: font.display, fontSize: 19, letterSpacing: -0.5 },
  link: { fontFamily: font.bold, fontSize: 14, letterSpacing: -0.2 },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: font.medium, fontSize: 13 },
  eyebrow: { fontFamily: font.bold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase" },
  card: { padding: 18, borderRadius: 23, gap: 14 },
  icon: { width: 46, height: 46, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  pill: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 24, alignSelf: "flex-start" },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, marginTop: -24 },
});
