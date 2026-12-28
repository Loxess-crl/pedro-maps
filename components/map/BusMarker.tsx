import { Bus, busName } from "@/hooks/useLiveBuses";
import { continueMotion, Motion, planMotion, sampleMotion } from "@/utils/busMotion";
import { Coordinate, Journey, RouteLine } from "@/utils/route";
import { MaterialIcons } from "@expo/vector-icons";
import { RefObject, useLayoutEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { MapMarker as NativeMarker, MapPolyline, Polyline } from "react-native-maps";
import { MapMarker } from "./MapMarker";
import { ink as navy, lime, useMapTheme } from "./theme";

type Props = {
  bus: Bus;
  selected: boolean;
  live: boolean;
  line?: RouteLine | null;
  journey?: Journey;
  followMap?: RefObject<MapView | null>;
  onPress: () => void;
};

const empty: Coordinate[] = [];

export function BusMarker({ bus, selected, live, line, journey, followMap, onPress }: Props) {
  const { colors: c, mode } = useMapTheme();
  const marker = useRef<NativeMarker>(null);
  const trail = useRef<MapPolyline>(null);
  const shown = useRef<Coordinate>({ latitude: bus.latitude, longitude: bus.longitude });
  const last = useRef<{ receivedAt: number; motion: Motion; started: number } | null>(null);
  const camera = useRef<MapView | null>(null);
  const along = journey?.along;
  const progress = !!journey?.direction;

  // Zoom once when follow is enabled. From then on the camera uses the
  // displayed position, preserving the user's zoom between reports.
  useLayoutEffect(() => {
    if (!followMap?.current) return;
    const map = followMap.current;
    map.animateCamera({ center: shown.current, zoom: 16 }, { duration: 450 });
    const timer = setTimeout(() => {
      camera.current = map;
      map.setCamera({ center: shown.current });
    }, 500);
    return () => {
      clearTimeout(timer);
      camera.current = null;
    };
  }, [followMap]);

  useLayoutEffect(() => {
    const previous = last.current;
    const next = planMotion(shown.current, bus, line, previous?.motion.snapped, along);
    const started = performance.now();
    const motion = previous
      ? continueMotion(
          next,
          previous.motion,
          started - previous.started,
          previous.receivedAt === bus.receivedAt
        )
      : next;
    last.current = { receivedAt: bus.receivedAt, motion, started };
    let frame = 0;
    let lastPaint = -Infinity;
    let lastTrail = -Infinity;
    // Keep per-frame changes local to native map objects. The map, route,
    // stations and information sheet render only when actual data changes.
    function draw() {
      const elapsed = performance.now() - started;
      const done = elapsed >= motion.duration;
      if (!done) frame = requestAnimationFrame(draw);
      if (!done && elapsed - lastPaint < (selected ? 15 : 32)) return;
      lastPaint = elapsed;
      const { position, index } = sampleMotion(motion, done ? motion.duration : elapsed);
      shown.current = position;
      marker.current?.setNativeProps({ coordinate: position });
      camera.current?.setCamera({ center: position });
      // Only the few metres between the icon and the latest received
      // position need repainting. Keep the rest of the polyline static.
      if (trail.current && (done || elapsed - lastTrail >= 85)) {
        lastTrail = elapsed;
        trail.current.setNativeProps({
          coordinates: !done && motion.onRoute ? [position, ...motion.path.slice(index)] : empty,
        });
      }
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [bus, line, selected, along, progress]);

  const fill = !live ? c.muted : selected ? lime : navy;
  const ink = !live ? c.surface : selected ? navy : lime;
  return (
    <>
      {progress && (
        <Polyline ref={trail} coordinates={empty} strokeColor={c.line} strokeWidth={6} zIndex={4} />
      )}
      <MapMarker
        key={`${selected}-${mode}-${live}-${busName(bus)}`}
        markerRef={marker}
        coordinate={shown.current}
        anchor={{ x: 0.5, y: 0.5 }}
        onPress={onPress}
        zIndex={selected ? 30 : 12}
        stopPropagation
      >
        <View
          style={[
            styles.marker,
            { backgroundColor: fill, borderColor: selected ? navy : "#FFFFFF" },
          ]}
        >
          <MaterialIcons name="directions-bus" size={17} color={ink} />
          <Text allowFontScaling={false} style={[styles.label, { color: ink }]}>
            {busName(bus).slice(-3).trim()}
          </Text>
        </View>
      </MapMarker>
    </>
  );
}

const styles = StyleSheet.create({
  marker: {
    width: 36,
    height: 36,
    borderRadius: 13,
    borderWidth: 2.5,
    justifyContent: "center",
    alignItems: "center",
  },
  label: { fontSize: 10, lineHeight: 11, includeFontPadding: false, fontWeight: "800" },
});
