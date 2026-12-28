import { Action, Brand, ui } from "@/components/TransitUI";
import { ink, lime } from "@/components/map/theme";
import StorageService from "@/services/storageService";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import LottieView from "lottie-react-native";
import { useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const pages = [
  {
    title: "Tu bus en el mapa",
    description: "Selecciona un bus para ver por dónde va y cuánto falta para tu paradero.",
    source: require("@/assets/animations/bus.json"),
  },
  {
    title: "Planea tu viaje",
    description: "Busca tu paradero y consulta las rutas y los horarios de cada día.",
    source: require("@/assets/animations/location.json"),
  },
  {
    title: "Entra con tu cuenta",
    description:
      "Usa tu correo institucional de la UNPRG para acceder al transporte universitario.",
    source: require("@/assets/animations/success.json"),
  },
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ScrollView>(null);
  async function goToLogin() {
    try {
      await StorageService.completeOnboarding();
      router.replace("/(auth)/login");
    } catch {
      Alert.alert("No se pudo continuar", "Vuelve a intentarlo.");
    }
  }
  const last = index === pages.length - 1;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: ink }} edges={["top", "bottom"]}>
      <StatusBar style="light" />
      <View style={[ui.row, { padding: 22, justifyContent: "space-between" }]}>
        <Brand inverse />
        {!last && (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={goToLogin}>
            <Text style={[ui.link, { color: "#fff" }]}>Omitir</Text>
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={pager}
        pagingEnabled
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={() => pager.current?.scrollTo({ x: index * width, animated: false })}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {pages.map((page, i) => (
          <ScrollView
            key={page.title}
            style={{ width }}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 22,
              paddingVertical: 10,
              gap: 16,
            }}
          >
            <View
              style={{
                flex: 1,
                minHeight: Math.min(200, height * 0.3),
                backgroundColor: "#EDF3FF",
                borderRadius: 34,
                marginBottom: 16,
                overflow: "hidden",
              }}
            >
              <LottieView
                source={page.source}
                autoPlay
                loop
                style={{ width: "100%", height: "100%", position: "absolute" }}
              />
            </View>
            <Text style={[ui.eyebrow, { color: lime }]}>
              0{i + 1} / 0{pages.length}
            </Text>
            <Text style={[ui.title, { color: "#fff" }]}>{page.title}</Text>
            <Text
              style={[ui.body, { color: "#CDD7E8", fontSize: 16, lineHeight: 25, minHeight: 76 }]}
            >
              {page.description}
            </Text>
          </ScrollView>
        ))}
      </ScrollView>
      <View style={{ padding: 22 }}>
        <Action
          icon={last ? "navigate" : "arrow-forward"}
          label={last ? "Comenzar" : "Siguiente"}
          onPress={() => {
            if (last) return goToLogin();
            pager.current?.scrollTo({ x: width * (index + 1) });
            setIndex(index + 1);
          }}
        />
      </View>
    </SafeAreaView>
  );
}
