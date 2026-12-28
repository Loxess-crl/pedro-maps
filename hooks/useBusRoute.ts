import { useFetch } from "@/hooks/useFetch";
import { getRoute, getRoutes } from "@/services/routeService";
import { buildRoute } from "@/utils/route";
import { useCallback } from "react";

export function useBusRoute(assignment: { id?: number; name: string } | null) {
  const id = assignment?.id;
  const name = assignment?.name;
  const { data, error, isLoading, refresh } = useFetch(
    useCallback(async () => {
      if (!name) return null;
      // Schedules only include the route summary. If unavailable, accept a
      // unique exact name from the catalog, never the first fuzzy search hit.
      let route = id != null ? await getRoute(id) : null;
      if (route?.name.trim() !== name) {
        const result = (await getRoutes({ search: name, perPage: 100 })).data;
        const matches = result.data.filter((r) => r.name.trim() === name);
        route = matches.length === 1 && !(result.meta?.lastPage > 1) ? matches[0] : null;
      }
      const line = route ? buildRoute(route.points, route.bus_stop_points) : null;
      return { id, name, line };
    }, [id, name])
  );

  const current = data && data.name === name && data.id === id ? data : null;
  const pending = name && !current && !error;
  const message = !name
    ? null
    : isLoading || pending
      ? "Cargando recorrido…"
      : error
        ? "No se pudo cargar la ruta."
        : !current?.line?.length
          ? "Recorrido no disponible."
          : null;
  return { line: current?.line, message, retry: error && name ? refresh : undefined };
}
