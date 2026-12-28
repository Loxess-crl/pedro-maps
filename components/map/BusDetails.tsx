import { Bus, busName } from "@/hooks/useLiveBuses";
import { Coordinate, formatDistance, Journey, RouteLine } from "@/utils/route";
import { formatArrival, getArrivalsMessage, getTripStatus } from "@/utils/trip";
import { Ionicons } from "@expo/vector-icons";
import { Action, ui } from "@/components/TransitUI";
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, ink, lime, useMapTheme } from "./theme";

type DetailsProps = {
  bus: Bus;
  live: boolean;
  name?: string;
  line?: RouteLine | null;
  journey?: Journey;
  message: string | null;
  retry?: () => void;
  expanded: boolean;
  following: boolean;
  onFollow: () => void;
  onExpand: () => void;
  onClose: () => void;
  onStop: (point: Coordinate) => void;
};

export function BusDetails({
  bus,
  live,
  name,
  line,
  journey,
  message,
  retry,
  expanded,
  onExpand,
  following,
  onFollow,
  onClose,
  onStop,
}: DetailsProps) {
  const { colors: c } = useMapTheme();
  const { height } = useWindowDimensions();
  const { label, tone } = getTripStatus(bus.trip, live);
  const arrivalMessage = getArrivalsMessage(bus.trip, live);
  const arrivals = arrivalMessage ? null : bus.trip?.arrivals;
  const next = arrivals?.[0];
  const stops = journey?.stops ?? [];
  const unknownStops = arrivals?.filter((a) => !stops.some((s) => s.id === a.stop_id)) ?? [];
  const hasRoute = !!line?.length && !!journey;
  const waiting = hasRoute && !journey.direction && live && bus.trip?.status !== "off_route";
  const noArrivals =
    !live || bus.trip?.status === "off_route" || bus.trip?.status === "off_schedule"
      ? arrivalMessage
      : !name
        ? "Sin ruta asignada"
        : line && !stops.length
          ? "Sin paraderos registrados"
          : arrivalMessage;
  const hint =
    message ||
    (journey?.away
      ? "El bus se alejó del trazado. Se muestra su posición GPS."
      : waiting
        ? "Determinando el sentido…"
        : null);
  const routeInfo = line?.loop ? "Circuito" : "Ruta";

  const count = stops.length + unknownStops.length;
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderRelease: (_, g) => {
      if (g.dy < -24 && !expanded) onExpand();
      if (g.dy > 24) {
        if (expanded) onExpand();
        else onClose();
      }
    },
  });
  const eta = next && formatArrival(next.eta_s);
  return (
    <View
      style={[
        ui.sheet,
        {
          backgroundColor: c.surface,
          maxHeight: height * (expanded ? 0.55 : 0.42),
          paddingBottom: 6,
        },
      ]}
    >
      <View {...swipe.panHandlers} style={{ paddingHorizontal: 20 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Reducir ficha" : "Ampliar ficha"}
          onPress={onExpand}
          style={{ alignSelf: "center", paddingTop: 10, paddingBottom: 8, paddingHorizontal: 30 }}
        >
          <View style={{ backgroundColor: c.border, width: 42, height: 5, borderRadius: 4 }} />
        </Pressable>
        <View style={ui.row}>
          <View style={[styles.busIcon, { backgroundColor: ink }]}>
            <Ionicons name="bus" color={lime} size={19} />
          </View>
          <Text style={[ui.link, { color: c.text, fontSize: 16, flexShrink: 1 }]} numberOfLines={1}>
            {busName(bus)}
          </Text>
          <View
            style={[
              ui.row,
              styles.badge,
              {
                backgroundColor:
                  tone === "positive" ? c.success : tone === "warning" ? c.caution : c.background,
              },
            ]}
          >
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c[tone] }} />
            <Text style={{ fontFamily: font.bold, color: c[tone], fontSize: 12 }}>{label}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar detalles"
            onPress={onClose}
            hitSlop={6}
            style={[styles.close, { backgroundColor: c.background }]}
          >
            <Ionicons name="close" size={21} color={c.text} />
          </Pressable>
        </View>
      </View>
      <ScrollView
        key={String(expanded)}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12, paddingVertical: 11 }}
      >
        {hasRoute && !line.loop ? (
          <View style={[ui.row, { gap: 9 }]}>
            <Text
              style={[styles.place, { color: c.text }]}
              numberOfLines={expanded ? undefined : 1}
              adjustsFontSizeToFit={!expanded}
              minimumFontScale={0.76}
            >
              {journey.from}
            </Text>
            <Ionicons
              name={journey.direction ? "arrow-forward" : "swap-horizontal"}
              size={22}
              color={c.primary}
            />
            <Text
              style={[styles.place, { color: c.text }]}
              numberOfLines={expanded ? undefined : 1}
              adjustsFontSizeToFit={!expanded}
              minimumFontScale={0.76}
            >
              {journey.to}
            </Text>
          </View>
        ) : (
          <Text style={[styles.place, { color: c.text }]} numberOfLines={expanded ? undefined : 2}>
            {name || "Sin ruta asignada"}
          </Text>
        )}
        {!!hint && (
          <View style={ui.row}>
            <Text style={[ui.small, { color: c.muted, flex: 1 }]}>{hint}</Text>
            {retry && (
              <Pressable hitSlop={10} onPress={retry} accessibilityRole="button">
                <Text style={[ui.link, { color: c.primary }]}>Reintentar</Text>
              </Pressable>
            )}
          </View>
        )}
        {next ? (
          <View style={[ui.row, styles.next, { backgroundColor: c.tint }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: c.primary, fontFamily: font.bold, fontSize: 12 }}>
                {next.eta_s === 0 ? "Paradero actual" : "Próxima parada"}
                {next.distance_m > 30 ? `  ·  ${formatDistance(next.distance_m)}` : ""}
              </Text>
              <Text
                style={{ fontSize: 17, fontFamily: font.bold, letterSpacing: -0.45, color: c.text }}
                numberOfLines={expanded ? undefined : 2}
              >
                {next.name}
              </Text>
            </View>
            {next.eta_s === 0 ? (
              <Ionicons color={c.primary} name="location" size={25} />
            ) : (
              <Text
                style={{
                  color: c.primary,
                  fontFamily: font.display,
                  fontSize: 17,
                  maxWidth: "42%",
                  textAlign: "right",
                }}
              >
                {eta?.endsWith(" min") && !eta.includes(" h") ? (
                  <>
                    <Text style={{ fontSize: 31, letterSpacing: -1.3 }}>{eta.split(" ")[0]}</Text>{" "}
                    min
                  </>
                ) : (
                  eta
                )}
              </Text>
            )}
          </View>
        ) : (
          <Text style={[ui.body, { color: c.muted }]}>{noArrivals}</Text>
        )}
        {expanded && (
          <>
            <View style={[ui.row, { flexWrap: "wrap", gap: 14 }]}>
              {hasRoute && (
                <View style={ui.row}>
                  <Ionicons name="flag-outline" size={16} color={c.muted} />
                  <Text style={[ui.small, { color: c.muted }]}>
                    {journey.metresLeft != null && !line.loop
                      ? `${formatDistance(journey.metresLeft)} al destino`
                      : `${routeInfo} · ${formatDistance(line.length)}`}
                  </Text>
                </View>
              )}
              {bus.trip?.capacity != null && (
                <View style={ui.row}>
                  <Ionicons name="people-outline" size={17} color={c.muted} />
                  <Text style={[ui.small, { color: c.muted }]}>
                    Máx. {bus.trip.capacity} pasajeros
                  </Text>
                </View>
              )}
              {!live && (
                <Text style={[ui.small, { color: c.muted }]}>
                  Última señal a las {new Date(bus.receivedAt).toTimeString().slice(0, 8)}
                </Text>
              )}
            </View>
            {!!count && (
              <Text style={[ui.eyebrow, { color: c.muted, marginTop: 4 }]}>
                Paraderos · {count}
              </Text>
            )}
            <View>
              {stops.map((stop, index) => {
                const arrival = arrivals?.find((a) => a.stop_id === stop.id);
                const isNext = next?.stop_id === stop.id;
                return (
                  <Pressable
                    key={stop.id}
                    onPress={() => onStop(stop.point)}
                    accessibilityRole="button"
                    accessibilityHint="Ver en el mapa"
                    style={[ui.row, { minHeight: 50 }]}
                  >
                    <View
                      style={{
                        width: 23,
                        alignItems: "center",
                        justifyContent: "center",
                        alignSelf: "stretch",
                      }}
                    >
                      {index > 0 && (
                        <View style={[styles.track, { top: 0, backgroundColor: c.border }]} />
                      )}
                      {index < stops.length - 1 && (
                        <View style={[styles.track, { bottom: 0, backgroundColor: c.border }]} />
                      )}
                      <View
                        style={{
                          width: isNext ? 18 : 12,
                          height: isNext ? 18 : 12,
                          borderRadius: 10,
                          backgroundColor: isNext ? lime : c.surface,
                          borderWidth: 3,
                          borderColor: arrival ? c.line : c.passed,
                        }}
                      />
                    </View>
                    <Text
                      style={[
                        ui.body,
                        { flex: 1, color: c.text, fontFamily: isNext ? font.display : font.medium },
                      ]}
                    >
                      {stop.name}
                    </Text>
                    {!!arrival && (
                      <Text style={[ui.link, { color: c.primary }]}>
                        {formatArrival(arrival.eta_s)}
                      </Text>
                    )}
                    <Ionicons name="chevron-forward" size={16} color={c.muted} />
                  </Pressable>
                );
              })}
              {unknownStops.map((a) => (
                <View key={a.stop_id} style={[ui.row, { minHeight: 44 }]}>
                  <Text style={[ui.body, { flex: 1, color: c.text }]}>{a.name}</Text>
                  <Text style={[ui.link, { color: c.primary }]}>{formatArrival(a.eta_s)}</Text>
                </View>
              ))}
            </View>
            {hasRoute && !line.loop && !!name && (
              <Text style={[ui.small, { color: c.muted }]}>Ruta asignada · {name}</Text>
            )}
          </>
        )}
      </ScrollView>
      <View style={[ui.row, { paddingHorizontal: 18 }]}>
        <View style={{ flex: 1 }}>
          <Action
            label={expanded ? "Ver menos" : count ? "Paraderos" : "Detalles"}
            icon={expanded ? "chevron-down" : "list"}
            secondary
            onPress={onExpand}
          />
        </View>
        <View style={{ flex: 1.08 }}>
          <Action
            label={!live ? "Ubicar bus" : following ? "Siguiendo" : "Seguir bus"}
            icon={following ? "checkmark-circle" : "navigate"}
            onPress={onFollow}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  busIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 5, gap: 6, borderRadius: 15 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  place: { fontFamily: font.display, fontSize: 24, letterSpacing: -0.9, flexShrink: 1 },
  next: { paddingHorizontal: 16, paddingVertical: 13, borderRadius: 20, minHeight: 75 },
  track: { position: "absolute", width: 2, height: "50%" },
});
