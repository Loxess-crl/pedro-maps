import { useAppActive } from "@/hooks/useAppActive";
import { useTodaySchedule } from "@/hooks/useSchedule";
import { connectToPrivateChannel, disconnectWS, LocationPayload } from "@/services/wsService";
import { Bus, updateBus } from "@/utils/busMotion";
import { coordinate } from "@/utils/route";
import { isWithinAnyWindow } from "@/utils/schedule";
import { SIGNAL_LOST_MS } from "@/utils/trip";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

const CHANNEL = "private-LocationChannel";
const FIRST_REPORT_MS = 8000;

export type { Bus } from "@/utils/busMotion";

type Connection = "connecting" | "live" | "lost";

export const busName = (bus: Bus) => bus.trip?.plate || `Bus ${bus.id}`;

export function useLiveBuses() {
  const [buses, setBuses] = useState<Record<string, Bus>>({});
  const [connection, setConnection] = useState<Connection>("connecting");
  const isAppActive = useAppActive();
  const {
    data: schedules,
    isLoading: schedulesLoading,
    error: schedulesError,
    reload: reloadSchedules,
  } = useTodaySchedule();

  const isLive = connection === "live";
  const [isSearching, setIsSearching] = useState(true);
  const serviceActive = isWithinAnyWindow(schedules);

  useEffect(() => {
    if (!isLive) {
      setIsSearching(true);
      return;
    }
    const timeout = setTimeout(() => setIsSearching(false), FIRST_REPORT_MS);
    return () => clearTimeout(timeout);
  }, [isLive]);

  useFocusEffect(
    useCallback(() => {
      // Android freezes the connection while the phone is locked.
      if (!isAppActive) return;
      let mounted = true;
      let state: Connection = "connecting";
      const update = (next: Connection) => {
        if (!mounted) return;
        if (next === "live" && state === "lost") void reloadSchedules();
        state = next;
        setConnection(next);
      };

      const connectWebSocket = async () => {
        try {
          await connectToPrivateChannel(
            CHANNEL,
            (payload: LocationPayload) => {
              const point = coordinate(payload.location);
              if (!point || !mounted || payload.transport_unit_id == null) return;
              const id = String(payload.transport_unit_id);
              const receivedAt = Date.now();
              const timestamp = Date.parse(payload.timestamp);
              setBuses((prev) => {
                const next = updateBus(id, prev[id], {
                  ...point,
                  receivedAt,
                  observedAt: Number.isFinite(timestamp) ? timestamp : null,
                  speed: payload.location.speed,
                  trip: payload.trip,
                });
                return next === prev[id] ? prev : { ...prev, [id]: next };
              });
            },
            (connected) => {
              if (connected) update("live");
              else if (state === "live") update("lost");
            }
          );
        } catch (error) {
          console.log("Error conectando WebSocket:", error);
          update("lost");
        }
      };

      void connectWebSocket();

      const markLostBuses = () =>
        setBuses((prev) => {
          const lost = Object.values(prev).filter(
            (bus) => bus.isLive && Date.now() - bus.receivedAt > SIGNAL_LOST_MS
          );
          if (lost.length === 0) return prev;
          const next = { ...prev };
          lost.forEach((bus) => (next[bus.id] = { ...bus, isLive: false }));
          return next;
        });
      markLostBuses();
      const signalTimer = setInterval(markLostBuses, 5000);

      return () => {
        mounted = false;
        clearInterval(signalTimer);
        disconnectWS();
        setConnection("connecting");
      };
    }, [isAppActive, reloadSchedules])
  );

  const list = Object.values(buses);
  const count = list.filter((bus) => bus.isLive).length;
  const status =
    connection === "lost"
      ? "Reconectando…"
      : !isLive
        ? "Conectando…"
        : isSearching && !count
          ? "Buscando buses…"
          : count === 1
            ? "1 bus activo"
            : `${count} buses activos`;
  const empty =
    !isLive || isSearching || count || schedulesLoading
      ? null
      : schedulesError
        ? "Sin buses activos. No se pudieron consultar los horarios."
        : !serviceActive
          ? "Servicio fuera de horario"
          : "No hay buses disponibles";
  return { buses, list, count, status, connection, empty, schedules };
}
