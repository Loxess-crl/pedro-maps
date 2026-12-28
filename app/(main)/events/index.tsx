import { Screen, StateMessage, ui } from "@/components/TransitUI";
import { useMapTheme } from "@/components/map/theme";
import { useAppActive } from "@/hooks/useAppActive";
import { useEvents } from "@/hooks/useEvent";
import { Event } from "@/interfaces/event.interface";
import {
  connectToPrivateChannel,
  disconnectWS,
  EventNotificationPayload,
} from "@/services/wsService";
import { Ionicons } from "@expo/vector-icons";
import { formatRelative } from "date-fns";
import { es } from "date-fns/locale";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";

const EVENTS_CHANNEL = "private-EventChannel";

const EventsPage = () => {
  const isAppActive = useAppActive();
  const { data, isLoading, error, refresh, reload } = useEvents();
  const [wsConnected, setWsConnected] = useState(false);
  const [hasNewEvents, setHasNewEvents] = useState(false);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // WebSocket connection for real-time event updates
  useFocusEffect(
    useCallback(() => {
      if (!isAppActive) return;
      let mounted = true;

      const connectWebSocket = async () => {
        try {
          await connectToPrivateChannel<EventNotificationPayload>(
            EVENTS_CHANNEL,
            () => {
              if (!mounted) return;

              setHasNewEvents(true);
              if (refreshTimeoutRef.current) {
                clearTimeout(refreshTimeoutRef.current);
              }

              refreshTimeoutRef.current = setTimeout(() => {
                if (mounted) {
                  void reload();
                  setHasNewEvents(false);
                }
              }, 1500);
            },
            (connected) => {
              if (!mounted) return;
              setWsConnected(connected);
              // Brings the events published while it was not listening.
              if (connected) void reload();
            }
          );
        } catch (error) {
          console.log("Error conectando WebSocket para eventos:", error);
        }
      };
      void connectWebSocket();

      return () => {
        mounted = false;
        if (refreshTimeoutRef.current) {
          clearTimeout(refreshTimeoutRef.current);
        }
        disconnectWS();
        setWsConnected(false);
      };
    }, [isAppActive, reload])
  );

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, []);

  // Format relative time
  const getRelativeTime = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return formatRelative(date, new Date(), { locale: es });
    } catch {
      return "Fecha inválida";
    }
  };

  // Check if event is expired
  const isEventExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    try {
      return new Date(expiresAt) < new Date();
    } catch {
      return false;
    }
  };

  // Check if event is active (between start_at and expires_at)
  const isEventActive = (startAt: string, expiresAt: string | null) => {
    try {
      const now = new Date();
      const start = new Date(startAt);
      return now >= start && (!expiresAt || now <= new Date(expiresAt));
    } catch {
      return false;
    }
  };

  const getEventOrder = (event: Event) => {
    if (isEventExpired(event.expires_at)) return 2;
    return isEventActive(event.start_at, event.expires_at) ? 0 : 1;
  };

  const getActiveEventsCount = () => {
    if (!data) return 0;
    return data.filter((event) => isEventActive(event.start_at, event.expires_at)).length;
  };

  const getCriticalEventsCount = () => {
    if (!data) return 0;
    return data.filter(
      (event) =>
        (event.severity === "C" || event.severity === "H") &&
        isEventActive(event.start_at, event.expires_at)
    ).length;
  };

  const { colors: c } = useMapTheme();
  const severity = {
    L: { label: "Baja", color: c.primary, bg: c.tint },
    M: { label: "Media", color: c.warning, bg: c.caution },
    H: { label: "Alta", color: c.danger, bg: c.alert },
    C: { label: "Crítica", color: c.danger, bg: c.alert },
  };
  const critical = getCriticalEventsCount();
  return (
    <Screen
      title="Avisos"
      action={
        <View style={[ui.row, { gap: 6 }]}>
          <Ionicons
            name={wsConnected ? "radio" : "cloud-offline-outline"}
            size={18}
            color={wsConnected ? c.positive : c.muted}
          />
          <Text style={[ui.small, { color: wsConnected ? c.positive : c.muted }]}>
            {hasNewEvents ? "Actualizando…" : wsConnected ? "En vivo" : "Sin conexión"}
          </Text>
        </View>
      }
    >
      <ScrollView
        contentContainerStyle={ui.stack}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={c.primary} />
        }
      >
        {isLoading || error || !data?.length ? (
          <StateMessage
            icon="notifications-outline"
            loading={isLoading}
            retry={refresh}
            title={error ? "Error al cargar los avisos" : "No hay avisos"}
            detail={
              error
                ? "Comprueba tu conexión e inténtalo de nuevo."
                : "Aquí aparecerán los cambios del servicio universitario."
            }
          />
        ) : (
          <>
            <View style={[ui.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
              <Text style={[ui.small, { color: c.muted }]}>
                {getActiveEventsCount()} de {data.length} vigentes
              </Text>
              {critical > 0 && (
                <Text style={[ui.small, { color: c.danger }]}>{critical} de alta prioridad</Text>
              )}
            </View>
            {[...data]
              .sort((a, b) => getEventOrder(a) - getEventOrder(b))
              .map((item) => {
                const style = severity[item.severity] ?? severity.L;
                const order = getEventOrder(item);
                const color = order === 2 ? c.muted : style.color;
                return (
                  <View key={item.id} style={[ui.card, { backgroundColor: c.surface }]}>
                    <View style={[ui.row, { justifyContent: "space-between" }]}>
                      <View
                        style={[
                          ui.pill,
                          ui.row,
                          { backgroundColor: order === 2 ? c.background : style.bg, gap: 6 },
                        ]}
                      >
                        <Ionicons
                          name={
                            item.severity === "L"
                              ? "information-circle-outline"
                              : "alert-circle-outline"
                          }
                          color={color}
                          size={17}
                        />
                        <Text style={[ui.small, { color }]}>
                          Prioridad {style.label.toLowerCase()}
                        </Text>
                      </View>
                      <Text style={[ui.small, { color: order === 0 ? c.positive : c.muted }]}>
                        {["Vigente", "Próximo", "Finalizado"][order]}
                      </Text>
                    </View>
                    <View style={{ gap: 6 }}>
                      <Text style={[ui.heading, { color: c.text }]}>{item.name}</Text>
                      <Text style={[ui.body, { color: c.muted }]}>{item.description}</Text>
                    </View>
                    <View
                      style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: 12, gap: 5 }}
                    >
                      <Text style={[ui.small, { color: c.muted }]}>
                        Desde {getRelativeTime(item.start_at)}
                      </Text>
                      <Text style={[ui.small, { color: c.muted }]}>
                        {item.expires_at
                          ? `Hasta ${getRelativeTime(item.expires_at)}`
                          : "Sin fecha de cierre"}
                      </Text>
                    </View>
                  </View>
                );
              })}
          </>
        )}
      </ScrollView>
    </Screen>
  );
};
export default EventsPage;
