import { formatArrival } from "@/utils/trip";
import { Journey, RouteLine } from "@/utils/route";
import { Text, View } from "react-native";
import { MapMarker as Marker } from "./MapMarker";
import { Polyline } from "react-native-maps";
import { useMapTheme } from "./theme";

const center = { x: 0.5, y: 0.5 };
const gold = "#FFBF31";
const navy = "#101B30";

export function RouteLayer({ line, journey }: { line: RouteLine; journey?: Journey }) {
  const { colors, mode } = useMapTheme();
  const { path, stations, loop } = line;
  const next = journey?.next;
  const terminals = loop ? [line.start] : [line.start, line.end];
  return (
    <>
      {path.length > 1 && (
        <>
          <Polyline coordinates={path} strokeWidth={10} strokeColor={colors.outline} zIndex={1} />
          <Polyline
            coordinates={path}
            strokeWidth={6}
            strokeColor={journey?.direction ? colors.passed : colors.line}
            zIndex={2}
          />
          {journey?.direction ? (
            <Polyline
              coordinates={journey.remaining}
              strokeWidth={6}
              strokeColor={colors.line}
              zIndex={3}
            />
          ) : null}
        </>
      )}
      {stations.map((stop) => {
        const isNext = next?.stop_id === stop.id;
        const arrival = journey?.arrivals?.find((a) => a.stop_id === stop.id);
        const size = isNext ? 22 : 14;
        return (
          <Marker
            key={`stop-${stop.id}-${mode}-${isNext}`}
            coordinate={stop.point}
            title={stop.name}
            description={arrival && formatArrival(arrival.eta_s)}
            anchor={center}
            zIndex={isNext ? 8 : 4}
          >
            <View
              style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: isNext ? gold : colors.surface,
                borderWidth: isNext ? 4 : 3,
                borderColor: isNext ? navy : colors.line,
              }}
            />
          </Marker>
        );
      })}
      {line.length > 0 &&
        terminals.map((station, index) => {
          const letter = index === 0 ? "A" : "B";
          const isNext = !!next && station?.id === next.stop_id;
          const label = loop
            ? "Circuito"
            : journey?.direction
              ? (index === 0) === (journey.direction === 1)
                ? "Origen"
                : "Destino"
              : `Punto ${letter}`;
          return (
            <Marker
              key={`terminal-${letter}-${isNext}`}
              coordinate={path[index ? path.length - 1 : 0]}
              title={station ? `${label} · ${station.name}` : label}
              description={isNext ? formatArrival(next.eta_s) : undefined}
              zIndex={9}
            >
              <View style={{ alignItems: "center" }}>
                <View
                  style={{
                    width: 29,
                    height: 29,
                    borderRadius: 15,
                    borderWidth: 2,
                    borderColor: "#FFFFFF",
                    backgroundColor: isNext ? gold : navy,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{ color: isNext ? navy : "#FFFFFF", fontWeight: "800", fontSize: 15 }}
                  >
                    {loop ? "↻" : letter}
                  </Text>
                </View>
                <View style={{ width: 3, height: 6, backgroundColor: navy }} />
              </View>
            </Marker>
          );
        })}
    </>
  );
}

