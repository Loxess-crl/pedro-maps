import { Screen, StateMessage, ui } from "@/components/TransitUI";
import { ink, lime, useMapTheme } from "@/components/map/theme";
import { useRoutes } from "@/hooks/useRoutes";
import { Route } from "@/interfaces/schedule.interface";
import { coordinate, Coordinate } from "@/utils/route";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

const params = { perPage: 100 };

// A compact preview of the actual polyline without mounting a map per row.
function RoutePreview({ route }: { route: Route }) {
  const points = (route.points ?? []).map(coordinate).filter((p): p is Coordinate => !!p);
  if (points.length < 2)
    return (
      <View style={[ui.icon, { backgroundColor: ink }]}>
        <Ionicons name="git-compare-outline" size={24} color={lime} />
      </View>
    );
  const xs = points.map((p) => p.longitude),
    ys = points.map((p) => p.latitude);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const scale = 56 / Math.max(x1 - x0, y1 - y0, 0.00001);
  const path = points
    .filter((_, i) => i % Math.ceil(points.length / 24) === 0 || i === points.length - 1)
    .map((p) => ({
      x: 42 + (p.longitude - (x0 + x1) / 2) * scale,
      y: 42 - (p.latitude - (y0 + y1) / 2) * scale,
    }));
  return (
    <View
      style={{ height: 84, width: 84, borderRadius: 20, backgroundColor: ink, overflow: "hidden" }}
    >
      {[16, 33, 50, 67].map((n) => (
        <View key={n}>
          <View
            style={{
              position: "absolute",
              left: n,
              height: 84,
              width: 1,
              backgroundColor: "#23354D",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: n,
              width: 84,
              height: 1,
              backgroundColor: "#23354D",
            }}
          />
        </View>
      ))}
      {path.slice(1).map((b, i) => {
        const a = path[i],
          dx = b.x - a.x,
          dy = b.y - a.y,
          w = Math.hypot(dx, dy) + 3;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              width: w,
              height: 3.5,
              borderRadius: 2,
              left: (a.x + b.x - w) / 2,
              top: (a.y + b.y) / 2 - 1.75,
              backgroundColor: lime,
              transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
            }}
          />
        );
      })}
      {[path[0], path[path.length - 1]].map((p, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: p.x - 5,
            top: p.y - 5,
            width: 10,
            height: 10,
            borderRadius: 6,
            borderWidth: 2.5,
            borderColor: "#fff",
            backgroundColor: i ? lime : ink,
          }}
        />
      ))}
    </View>
  );
}

export default function RoutesScreen() {
  const { colors: c } = useMapTheme();
  const [query, setQuery] = useState("");
  const { data, isLoading, error, refresh } = useRoutes(params);
  const router = useRouter();
  function open(route: Route) {
    router.push({
      pathname: "/(main)/routes/[id]",
      params: {
        id: String(route.id),
        name: route.name,
        description: route.description ?? "",
        points: JSON.stringify(route.points ?? []),
        stops: JSON.stringify(route.bus_stop_points ?? []),
      },
    });
  }

  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const search = normalize(query);
  const results = data?.filter((r) =>
    normalize(
      [r.name, r.description, ...(r.bus_stop_points ?? []).map((s) => s.name)].join(" ")
    ).includes(search)
  );
  return (
    <Screen title="Rutas">
      <View
        style={[
          ui.row,
          {
            marginHorizontal: 18,
            marginBottom: 16,
            paddingHorizontal: 16,
            backgroundColor: c.surface,
            borderRadius: 18,
          },
        ]}
      >
        <Ionicons name="search" size={21} color={c.muted} />
        <TextInput
          placeholder="Buscar ruta o paradero"
          placeholderTextColor={c.muted}
          accessibilityLabel="Buscar ruta o paradero"
          style={[ui.body, { flex: 1, minHeight: 52, color: c.text }]}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {!!query && (
          <TouchableOpacity
            accessibilityLabel="Borrar búsqueda"
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => setQuery("")}
          >
            <Ionicons name="close-circle" size={20} color={c.muted} />
          </TouchableOpacity>
        )}
      </View>
      <FlatList
        data={results}
        keyExtractor={(r) => String(r.id)}
        refreshing={isLoading && !!data}
        onRefresh={refresh}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={ui.stack}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <StateMessage
            icon="map-outline"
            loading={isLoading}
            retry={search && !error ? undefined : refresh}
            title={
              error
                ? "No se pudieron cargar las rutas"
                : search
                  ? "Sin resultados"
                  : "Sin rutas disponibles"
            }
            detail={search && !error ? "Prueba con otro nombre de ruta o paradero." : undefined}
          />
        }
        renderItem={({ item }) => {
          const count = item.bus_stop_points?.length ?? 0;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => open(item)}
              style={[ui.card, ui.row, { gap: 14, padding: 14, backgroundColor: c.surface }]}
            >
              <RoutePreview route={item} />
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={[ui.heading, { fontSize: 17, color: c.text }]}>{item.name}</Text>
                {!!item.description && (
                  <Text numberOfLines={2} style={[ui.small, { color: c.muted }]}>
                    {item.description}
                  </Text>
                )}
                <Text style={[ui.link, { color: c.primary, fontSize: 13 }]}>
                  {count === 1 ? "1 paradero" : `${count} paraderos`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" color={c.muted} size={18} />
            </TouchableOpacity>
          );
        }}
      />
    </Screen>
  );
}
