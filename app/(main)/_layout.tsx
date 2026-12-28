import { font, ink, lime, useMapTheme } from "@/components/map/theme";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Tabs } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const tabs = [
  ["schedule/index", "Horarios", "calendar-outline"],
  ["routes", "Rutas", "git-compare-outline"],
  ["home", "Mapa", "map-outline"],
  ["events/index", "Avisos", "notifications-outline"],
  ["profile/index", "Perfil", "person-outline"],
] as const;

function Dock({ state, navigation }: BottomTabBarProps) {
  const { colors: c, mode } = useMapTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: c.surface,
        paddingHorizontal: 15,
        paddingTop: 8,
        paddingBottom: Math.max(bottom, 10),
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          padding: 7,
          borderRadius: 32,
          backgroundColor: mode === "dark" ? "#060F1D" : ink,
        }}
      >
        {tabs.map(([name, label, icon]) => {
          const route = state.routes.find((r) => r.name === name);
          if (!route) return null;
          const active = state.routes[state.index].key === route.key;
          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
              activeOpacity={0.75}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!active && !event.defaultPrevented)
                  navigation.navigate(route.name, route.params);
              }}
              style={{
                flex: active ? 1.9 : 1,
                flexDirection: "row",
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                borderRadius: 26,
                backgroundColor: active ? lime : "transparent",
              }}
            >
              <Ionicons name={icon} size={22} color={active ? ink : "#C5D0E0"} />
              {active && (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.15}
                  style={{
                    fontFamily: font.bold,
                    fontSize: 14,
                    letterSpacing: -0.35,
                    color: ink,
                    flexShrink: 1,
                  }}
                >
                  {label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      initialRouteName="home"
      tabBar={(props) => <Dock {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {tabs.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
