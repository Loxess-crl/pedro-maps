import type { Trip, TripStatus } from "@/services/wsService";

// The bus reports every 5 seconds; after this long it is no longer live.
export const SIGNAL_LOST_MS = 30_000;

const STATUS_LABELS: Record<TripStatus, string> = {
  on_route: "En ruta",
  stopped: "Detenido",
  off_route: "Fuera de ruta",
  off_schedule: "Fuera de horario",
};

export function getTripStatus(trip: Trip | null | undefined, isLive: boolean) {
  if (!isLive) return { label: "Sin señal", tone: "warning" } as const;
  if (!trip) return { label: "En línea", tone: "positive" } as const;
  const tone =
    trip.status === "on_route" ? "positive" : trip.status === "off_schedule" ? "muted" : "warning";
  return { label: STATUS_LABELS[trip.status], tone } as const;
}

export function formatArrival(seconds: number) {
  if (seconds === 0) return "En el paradero";
  if (seconds < 60) return "Llegando";

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}

/** Explains why there is no list of arrivals, or null when there is one. */
export function getArrivalsMessage(trip: Trip | null | undefined, isLive: boolean) {
  if (!isLive) return "Sin datos recientes del bus.";
  if (trip?.status === "off_schedule") return "No tiene un horario en curso.";
  if (trip?.status === "off_route") return "El bus está fuera de su ruta.";
  if (!trip?.arrivals) return "Calculando los tiempos de llegada…";
  if (trip.arrivals.length === 0) return "Ya pasó por todos los paraderos.";
  return null;
}
