import { BusDetails } from "@/components/map/BusDetails";
import { BusMarker } from "@/components/map/BusMarker";
import { RouteLayer } from "@/components/map/RouteLayer";
import { font, ink, lime, initialRegion, shadow, useMapTheme } from "@/components/map/theme";
import { useBusRoute } from "@/hooks/useBusRoute";
import { Bus, busName, useLiveBuses } from "@/hooks/useLiveBuses";
import { useMyLocation } from "@/hooks/useMyLocation";
import { Coordinate, getJourney } from "@/utils/route";
import { assignedRoute } from "@/utils/schedule";
import { getTripStatus } from "@/utils/trip";
import { Brand, ui } from "@/components/TransitUI";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import MapView, { PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const position = ({ latitude, longitude }: Coordinate) => ({ latitude, longitude });

function MapButton({
  icon,
  label,
  onPress,
  active,
  loading,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  active?: boolean;
  loading?: boolean;
}) {
  const { colors: c } = useMapTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={loading}
      onPress={onPress}
      style={[styles.control, shadow, { backgroundColor: active ? lime : c.surface }]}
    >
      {loading ? (
        <ActivityIndicator color={c.primary} />
      ) : (
        <Ionicons name={icon} color={active ? ink : c.text} size={23} />
      )}
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const { colors: c, mapStyle, mode } = useMapTheme();
  const focused = useIsFocused();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const [satellite, setSatellite] = useState(false);
  const { isAllowed, isLocating, locate } = useMyLocation();
  const { buses, list, count, status, connection, empty, schedules } = useLiveBuses();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const { height, width } = useWindowDimensions();
  const compact = expanded || height < 660;
  const padding = useMemo(
    () => ({ top: Math.ceil(top) + (compact ? 10 : 72), bottom: 28, left: 0, right: 0 }),
    [top, compact]
  );
  const [follow, setFollow] = useState(false);
  const [ready, setReady] = useState(false);
  const map = useRef<MapView>(null);
  const framed = useRef<string | null>(null);
  const [overviewRequest, setOverviewRequest] = useState(0);
  const selected = selectedId != null ? buses[selectedId] : undefined;
  const connected = connection === "live";
  const live = connected && !!selected?.isLive;
  const assignment = selected ? assignedRoute(schedules, selected) : null;
  const { line, message, retry } = useBusRoute(assignment);
  const journey = useMemo(
    () =>
      selected && line
        ? getJourney(line, selected, selected.trip, live, selected.history)
        : undefined,
    [line, selected, live]
  );

  function select(id: string | null) {
    setSelectedId(id);
    setExpanded(false);
    setFollow(false);
    framed.current = null;
  }

  function center(point: Coordinate, zoom = 16) {
    map.current?.animateCamera({ center: position(point), zoom }, { duration: 450 });
  }

  async function locateMe() {
    const point = await locate();
    if (!point) return;
    setFollow(false);
    framed.current = "manual";
    center(point);
  }

  function overview() {
    framed.current = null;
    setFollow(false);
    setExpanded(false);
    setOverviewRequest((value) => value + 1);
  }

  const fit = useCallback(
    (bus: Bus) => {
      if (!line?.length) return center(bus, 15);
      map.current?.fitToCoordinates(
        [...line.path, ...line.stations.map((s) => s.point), position(bus)],
        {
          edgePadding: { top: 45, right: 86, bottom: 33, left: 35 },
          animated: true,
        }
      );
    },
    [line]
  );

  // Fit on selection, a new route or a change in sheet size. Subsequent reports
  // leave the student's zoom and pan intact unless they chose to follow.
  useEffect(() => {
    if (!ready || !focused || !list.length) return;
    if (follow && live) return;
    const key = selected
      ? `${selected.id}/${assignment?.name}/${line?.length}/${expanded}`
      : "fleet";
    if (framed.current === key || framed.current === "manual") return;
    const frame = requestAnimationFrame(() => {
      framed.current = key;
      if (selected) fit(selected);
      else {
        const visible = list.filter((bus) => bus.isLive);
        if (visible.length > 1) {
          map.current?.fitToCoordinates(visible.map(position), {
            edgePadding: { top: 35, right: 75, bottom: 38, left: 38 },
            animated: true,
          });
        } else center(visible[0] ?? list[0], 14);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    ready,
    focused,
    list,
    selected,
    follow,
    live,
    line,
    fit,
    assignment?.name,
    expanded,
    overviewRequest,
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {focused && <StatusBar style={mode === "dark" ? "light" : "dark"} />}
      <View style={{ flex: 1 }}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          provider={PROVIDER_GOOGLE}
          initialRegion={initialRegion}
          onMapReady={() => setReady(true)}
          moveOnMarkerPress={false}
          showsUserLocation={isAllowed}
          showsMyLocationButton={false}
          showsCompass={false}
          rotateEnabled={false}
          toolbarEnabled={false}
          customMapStyle={satellite ? [] : mapStyle}
          mapType={satellite ? "hybrid" : "standard"}
          mapPadding={padding}
          userInterfaceStyle={mode}
          onPanDrag={() => {
            if (follow) setFollow(false);
          }}
        >
          {line && <RouteLayer line={line} journey={journey} />}
          {list.map((bus) => (
            <BusMarker
              key={bus.id}
              line={selectedId === bus.id ? line : undefined}
              journey={selectedId === bus.id ? journey : undefined}
              followMap={
                selectedId === bus.id && follow && live && ready && focused ? map : undefined
              }
              bus={bus}
              live={connected && bus.isLive}
              selected={selectedId === bus.id}
              onPress={() => select(bus.id)}
            />
          ))}
        </MapView>

        <LinearGradient
          pointerEvents="none"
          colors={[c.background, c.background + "00"]}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: top + (compact ? 14 : 85),
          }}
        />
        {!compact && (
          <View pointerEvents="none" style={[styles.header, { top: top + 12 }]}>
            <View
              style={[
                styles.brand,
                shadow,
                { backgroundColor: ink, paddingRight: width < 370 ? 8 : 18 },
              ]}
            >
              <Brand inverse compact={width < 370} />
            </View>
            <View style={[ui.row, styles.status, shadow, { backgroundColor: c.surface }]}>
              <View
                style={{
                  borderRadius: 9,
                  padding: 4,
                  backgroundColor: connected && count ? c.success : c.background,
                }}
              >
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor:
                      connected && count ? c.positive : connection === "lost" ? c.warning : c.muted,
                  }}
                />
              </View>
              <Text
                maxFontSizeMultiplier={1.2}
                style={{ fontFamily: font.bold, color: c.text, fontSize: 13, flexShrink: 1 }}
              >
                {status}
              </Text>
            </View>
          </View>
        )}
        <View style={styles.controls}>
          {!expanded && (
            <MapButton
              label={satellite ? "Ver mapa base" : "Ver satélite"}
              icon="layers-outline"
              active={satellite}
              onPress={() => setSatellite(!satellite)}
            />
          )}
          {selected && (
            <MapButton label="Ver recorrido completo" icon="expand-outline" onPress={overview} />
          )}
          <MapButton
            label="Ver mi ubicación"
            icon="locate-outline"
            loading={isLocating}
            onPress={locateMe}
          />
        </View>
      </View>
      {selected ? (
        <BusDetails
          key={selected.id}
          bus={selected}
          live={live}
          name={assignment?.name}
          line={line}
          journey={journey}
          message={message}
          retry={retry}
          expanded={expanded}
          following={follow && live}
          onFollow={() => {
            setExpanded(false);
            if (live) setFollow(!follow);
            else {
              setFollow(false);
              framed.current = "manual";
              requestAnimationFrame(() => center(selected));
            }
          }}
          onExpand={() => setExpanded(!expanded)}
          onClose={() => select(null)}
          onStop={(point) => {
            setFollow(false);
            setExpanded(false);
            framed.current = "manual";
            requestAnimationFrame(() => center(point, 17));
          }}
        />
      ) : (
        <View
          style={[
            ui.sheet,
            { backgroundColor: c.surface, paddingTop: 19, paddingBottom: 6, gap: 13 },
          ]}
        >
          <View style={[ui.row, { paddingHorizontal: 20, justifyContent: "space-between" }]}>
            <Text style={[ui.heading, { color: c.text, flexShrink: 1, fontSize: 21 }]}>
              {list.length ? "Buses del campus" : "Transporte UNPRG"}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.navigate("/(main)/schedule")}
              hitSlop={10}
              style={[ui.row, { gap: 4 }]}
            >
              <Text style={[ui.link, { color: c.primary }]}>Horarios</Text>
              <Ionicons name="arrow-forward" size={16} color={c.primary} />
            </TouchableOpacity>
          </View>
          {list.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 17, gap: 12, flexGrow: 1 }}
            >
              {list.map((bus) => {
                const { label, tone } = getTripStatus(bus.trip, connected && bus.isLive);
                return (
                  <TouchableOpacity
                    activeOpacity={0.78}
                    accessibilityRole="button"
                    key={bus.id}
                    onPress={() => select(bus.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: c.background },
                      list.length === 1 ? { flex: 1 } : { width: 285 },
                    ]}
                  >
                    <View style={[ui.icon, { backgroundColor: ink }]}>
                      <Ionicons name="bus" color={lime} size={24} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={[ui.row, { gap: 7 }]}>
                        <Text style={{ color: c.text, fontFamily: font.display, fontSize: 16 }}>
                          {busName(bus)}
                        </Text>
                        <Text
                          style={{
                            color: c[tone],
                            fontFamily: font.bold,
                            fontSize: 12,
                            flexShrink: 1,
                          }}
                        >
                          {label}
                        </Text>
                      </View>
                      <Text style={[ui.small, { color: c.muted }]} numberOfLines={1}>
                        {bus.trip?.route || "Sin ruta asignada"}
                      </Text>
                    </View>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: lime,
                      }}
                    >
                      <Ionicons name="arrow-forward" size={19} color={ink} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <View style={[ui.row, { paddingHorizontal: 20, paddingBottom: 8 }]}>
              {empty || connection === "lost" ? (
                <Ionicons
                  name={connection === "lost" ? "cloud-offline-outline" : "time-outline"}
                  color={c.muted}
                  size={21}
                />
              ) : (
                <ActivityIndicator color={c.primary} />
              )}
              <Text style={[ui.body, { color: c.muted, flex: 1 }]}>
                {empty ||
                  (connection === "lost"
                    ? "Intentando recuperar la conexión…"
                    : "Localizando buses…")}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: "absolute",
    left: 15,
    right: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 9,
  },
  brand: { borderRadius: 28, padding: 8 },
  status: { borderRadius: 25, paddingVertical: 12, paddingHorizontal: 13, flexShrink: 1, gap: 7 },
  controls: { position: "absolute", right: 15, bottom: 46, gap: 10 },
  control: {
    width: 46,
    height: 46,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  chip: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 21 },
});
