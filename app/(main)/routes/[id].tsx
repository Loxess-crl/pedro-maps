import { RouteLayer } from "@/components/map/RouteLayer";
import { ui } from "@/components/TransitUI";
import { LinearGradient } from "expo-linear-gradient";
import { initialRegion, shadow, useMapTheme } from "@/components/map/theme";
import { DIRECTIONAL_MAPS_API_KEY } from "@/config/config";
import { useMyLocation } from "@/hooks/useMyLocation";
import { buildRoute, Coordinate, formatDistance } from "@/utils/route";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MapView from "react-native-maps";
import MapViewDirections from "react-native-maps-directions";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const snapPoints = ["28%", "60%", "90%"];

export default function RouteMapScreen() {
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const sheet = useRef<BottomSheet>(null);
  const { colors: c, mode, mapStyle } = useMapTheme();
  const { isAllowed } = useMyLocation();
  const { name, description, points, stops } = useLocalSearchParams<{
    name: string;
    description: string;
    points: string;
    stops: string;
  }>();
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(0);
  const [directions, setDirections] = useState<Coordinate[]>();
  const stations = useMemo(() => JSON.parse(stops || "[]") ?? [], [stops]);
  const original = useMemo(
    () => buildRoute(JSON.parse(points || "[]") ?? [], stations),
    [points, stations]
  );
  const line = useMemo(
    () => (directions ? buildRoute(directions, stations) : original),
    [directions, original, stations]
  );
  const path = original.path;
  const fit = useCallback(() => {
    if (!ready || !height) return;
    sheet.current?.snapToIndex(0);
    if (line.length) {
      map.current?.fitToCoordinates([...line.path, ...line.stations.map((s) => s.point)], {
        edgePadding: { top: 48, left: 38, right: 38, bottom: 35 },
        animated: true,
      });
    } else if (line.stations.length) {
      map.current?.animateCamera({ center: line.stations[0].point, zoom: 15 });
    }
  }, [line, height, ready]);

  useEffect(() => {
    fit();
  }, [fit]);

  const padding = useMemo(
    () => ({ top: Math.round(top) + 70, left: 0, right: 0, bottom: Math.round(height * 0.28) }),
    [height, top]
  );
  return (
    <View
      style={{ flex: 1, backgroundColor: c.background }}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <MapView
        ref={map}
        style={{ flex: 1 }}
        onMapReady={() => setReady(true)}
        initialRegion={initialRegion}
        toolbarEnabled={false}
        showsUserLocation={isAllowed}
        showsMyLocationButton={false}
        customMapStyle={mapStyle}
        mapPadding={padding}
        userInterfaceStyle={mode}
      >
        <RouteLayer line={line} />
        {/* Keep the original polyline visible until Directions succeeds for sparse itineraries. */}
        {DIRECTIONAL_MAPS_API_KEY && path.length >= 2 && path.length <= 27 && !directions ? (
          <MapViewDirections
            origin={path[0]}
            destination={path[path.length - 1]}
            waypoints={path.slice(1, -1)}
            apikey={DIRECTIONAL_MAPS_API_KEY}
            strokeColor={c.line}
            strokeWidth={5}
            onReady={(result) => {
              if (result.coordinates.length > 1) setDirections(result.coordinates);
            }}
          />
        ) : null}
      </MapView>

      <LinearGradient
        pointerEvents="none"
        colors={[c.background, c.background + "00"]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: top + 84 }}
      />
      <View style={[ui.row, styles.header, { top: top + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver a rutas"
          onPress={() => router.back()}
          style={[styles.button, shadow, { backgroundColor: c.surface }]}
        >
          <Ionicons name="arrow-back" size={23} color={c.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver recorrido completo"
          onPress={fit}
          style={[styles.button, shadow, { backgroundColor: c.surface }]}
        >
          <Ionicons name="expand-outline" size={21} color={c.text} />
        </Pressable>
      </View>
      <BottomSheet
        ref={sheet}
        index={0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        backgroundStyle={{ backgroundColor: c.surface, borderRadius: 30 }}
        handleIndicatorStyle={{ backgroundColor: c.border, width: 42 }}
      >
        <BottomSheetScrollView
          contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 24, gap: 14 }}
        >
          <Text style={[ui.title, { fontSize: 24, color: c.text }]}>{name}</Text>
          <View style={ui.row}>
            <Ionicons name="git-compare-outline" color={c.primary} size={18} />
            <Text style={[ui.link, { color: c.primary }]}>
              {line.length ? formatDistance(line.length) : "Sin trazado"}
            </Text>
            <View
              style={{ height: 14, width: 1, backgroundColor: c.border, marginHorizontal: 5 }}
            />
            <Ionicons name="location-outline" color={c.primary} size={18} />
            <Text style={[ui.link, { color: c.primary }]}>
              {line.stations.length === 1 ? "1 paradero" : `${line.stations.length} paraderos`}
            </Text>
          </View>
          {!!description && <Text style={[ui.body, { color: c.muted }]}>{description}</Text>}
          {line.stations.length > 0 && (
            <Text style={[ui.eyebrow, { color: c.muted, marginTop: 8 }]}>Paraderos</Text>
          )}
          {line.stations.map((stop, i) => (
            <Pressable
              key={stop.id}
              accessibilityRole="button"
              accessibilityHint="Ver en el mapa"
              style={[ui.row, { minHeight: 45 }]}
              onPress={() => {
                sheet.current?.snapToIndex(0);
                map.current?.animateCamera({ center: stop.point, zoom: 17 });
              }}
            >
              <View
                style={[
                  ui.icon,
                  { width: 34, height: 34, borderRadius: 17, backgroundColor: c.tint },
                ]}
              >
                <Text style={[ui.link, { color: c.primary }]}>{i + 1}</Text>
              </View>
              <Text style={[ui.body, { color: c.text, flex: 1 }]}>{stop.name}</Text>
              <Ionicons name="locate-outline" color={c.muted} size={18} />
            </Pressable>
          ))}
        </BottomSheetScrollView>
      </BottomSheet>
    </View>
  );
}
const styles = StyleSheet.create({
  header: { position: "absolute", left: 16, right: 16, justifyContent: "space-between" },
  button: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: "center",
    alignItems: "center",
  },
});
