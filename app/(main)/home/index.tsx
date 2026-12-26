import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useAppActive } from "@/hooks/useAppActive";
import { useMyLocation } from "@/hooks/useMyLocation";
import { useTodaySchedule } from "@/hooks/useSchedule";
import {
  connectToPrivateChannel,
  disconnectWS,
  LocationPayload,
  Trip,
} from "@/services/wsService";
import { isWithinAnyWindow } from "@/utils/schedule";
import {
  formatArrival,
  getArrivalsMessage,
  getTripStatus,
  SIGNAL_LOST_MS,
} from "@/utils/trip";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";

const CHANNEL = "private-LocationChannel";
const BusPng = require("@/assets/images/bus.png");
const { width: SCREEN_WIDTH } = Dimensions.get("window");
// Each bus reports every 5 seconds: before this, an empty map means nothing.
const FIRST_REPORT_MS = 8000;
// Distance from the bottom of the screen to the bus card.
const CARD_BOTTOM = 192;

type Bus = {
  id: string | number;
  latitude: number;
  longitude: number;
  trip?: Trip | null;
  receivedAt: number;
  isLive: boolean;
  isNew?: boolean;
};

type Connection = "connecting" | "live" | "lost";

const getBusName = (bus: Bus) => bus.trip?.plate ?? `Bus ${bus.id}`;

const AnimatedBusMarker = ({
  bus,
  isSelected,
  onPress,
}: {
  bus: Bus;
  isSelected: boolean;
  onPress: () => void;
}) => {
  const scaleAnim = useRef(new Animated.Value(bus.isNew ? 0 : 1)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (bus.isNew) {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 50,
        friction: 4,
      }).start();
    }
  }, [bus.isNew, scaleAnim]);

  useEffect(() => {
    if (isSelected) {
      Animated.loop(
        Animated.timing(ringAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        })
      ).start();
    } else {
      ringAnim.setValue(0);
    }
  }, [isSelected, ringAnim]);

  const ringScale = ringAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.5],
  });

  const ringOpacity = ringAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.6, 0.3, 0],
  });

  return (
    <Marker
      coordinate={{ latitude: bus.latitude, longitude: bus.longitude }}
      onPress={onPress}
      title={getBusName(bus)}
      description={getTripStatus(bus.trip, bus.isLive).label}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={isSelected ? 40 : 1}
    >
      <Animated.View
        style={{
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isSelected && (
          <Animated.View
            style={{
              position: "absolute",
              width: 80,
              alignItems: "center",
              justifyContent: "center",
              height: 80,
              borderRadius: 9999,
              borderWidth: 2,
              borderColor: "#3b82f6",
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            }}
          />
        )}

        <Animated.View
          style={{
            transform: [{ scale: scaleAnim }],
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 999,
          }}
        >
          <View
            className={`p-2 rounded-full border-2 ${
              isSelected
                ? "bg-blue-600 border-blue-400 shadow-lg"
                : "bg-white border-neutral-300 shadow-md"
            }`}
            style={{
              shadowColor: isSelected ? "#3b82f6" : "#000",
              shadowOffset: { width: 0, height: isSelected ? 4 : 2 },
              shadowOpacity: isSelected ? 0.4 : 0.1,
              shadowRadius: isSelected ? 6 : 3,
              elevation: isSelected ? 6 : 3,
              padding: 2,
            }}
          >
            <Image
              source={BusPng}
              style={{
                width: 28,
                height: 28,
                tintColor: isSelected ? "white" : "#374151",
              }}
            />
          </View>

          <View
            className={`absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full z-50 ${
              isSelected ? "bg-white" : "bg-blue-600"
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                isSelected ? "text-blue-600" : "text-white"
              }`}
            >
              {getBusName(bus).slice(-3).trim()}
            </Text>
          </View>
        </Animated.View>
      </Animated.View>
    </Marker>
  );
};

const BusInfoCard = ({
  bus,
  onClose,
  onHeight,
}: {
  bus: Bus;
  onClose: () => void;
  onHeight: (height: number) => void;
}) => {
  const slideAnim = useRef(new Animated.Value(300)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
  }, [slideAnim]);

  const handleClose = () => {
    Animated.timing(slideAnim, {
      toValue: 300,
      duration: 200,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const status = getTripStatus(bus.trip, bus.isLive);
  const arrivalsMessage = getArrivalsMessage(bus.trip, bus.isLive);

  return (
    <Animated.View
      style={{
        transform: [{ translateY: slideAnim }],
        bottom: CARD_BOTTOM,
      }}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      className="absolute left-4 right-4"
    >
      <Card className="bg-white rounded-2xl p-4 shadow-xl border-0">
        <View className="flex-row justify-between items-start mb-3">
          <View className="flex-1">
            <View className="flex-row items-center">
              <Text className="text-xl font-bold text-neutral-900 mr-2">
                {getBusName(bus)}
              </Text>
              <View className={`px-3 py-1 rounded-full ${status.color}`}>
                <Text className="text-sm font-medium">{status.label}</Text>
              </View>
            </View>
            {bus.trip?.route && (
              <Text className="text-neutral-600 mt-1">{bus.trip.route}</Text>
            )}
            {bus.trip?.capacity && (
              <Text className="text-neutral-600 mt-1">
                Capacidad: {bus.trip.capacity} pasajeros
              </Text>
            )}
          </View>
          <Pressable
            onPress={handleClose}
            className="w-8 h-8 bg-neutral-100 rounded-full items-center justify-center"
          >
            <Text className="text-neutral-600 font-semibold">✕</Text>
          </Pressable>
        </View>

        <View className="pt-3 border-t border-neutral-100">
          <Text className="text-sm font-semibold text-neutral-900 mb-1">
            Llegada estimada
          </Text>
          {arrivalsMessage ? (
            <Text className="text-sm text-neutral-500">{arrivalsMessage}</Text>
          ) : (
            <ScrollView style={{ maxHeight: 108 }} nestedScrollEnabled>
              {bus.trip?.arrivals?.map((arrival) => (
                <View
                  key={arrival.stop_id}
                  className="flex-row justify-between items-center py-1.5"
                >
                  <Text
                    className="flex-1 mr-3 text-sm text-neutral-700"
                    numberOfLines={1}
                  >
                    {arrival.name}
                  </Text>
                  <Text className="text-sm font-semibold text-neutral-900">
                    {formatArrival(arrival.eta_s)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </Card>
    </Animated.View>
  );
};

const BusChip = ({
  bus,
  isSelected,
  onPress,
}: {
  bus: Bus;
  isSelected: boolean;
  onPress: () => void;
}) => {
  const scaleAnim = useRef(new Animated.Value(bus.isNew ? 0 : 1)).current;

  useEffect(() => {
    if (bus.isNew) {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 60,
        friction: 6,
      }).start();
    }
  }, [bus.isNew, scaleAnim]);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        onPress={onPress}
        className={`px-4 py-3 rounded-2xl min-w-[80px] items-center shadow-sm ${
          isSelected
            ? "bg-blue-600 shadow-lg"
            : "bg-white border border-neutral-200"
        }`}
        style={{
          shadowColor: isSelected ? "#3b82f6" : "#000",
          shadowOffset: { width: 0, height: isSelected ? 4 : 2 },
          shadowOpacity: isSelected ? 0.3 : 0.1,
          shadowRadius: isSelected ? 8 : 4,
          elevation: isSelected ? 8 : 2,
        }}
      >
        <Text
          className={`font-bold text-sm ${
            isSelected ? "text-white" : "text-neutral-900"
          }`}
        >
          {getBusName(bus)}
        </Text>
        <Text
          className={`text-xs mt-1 ${
            isSelected ? "text-blue-100" : "text-neutral-600"
          }`}
        >
          {getTripStatus(bus.trip, bus.isLive).label}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

export default function HomeScreen() {
  const [buses, setBuses] = useState<Record<string | number, Bus>>({});
  const [selectedBusId, setSelectedBusId] = useState<string | number | null>(
    null
  );
  const [connection, setConnection] = useState<Connection>("connecting");
  const [cardHeight, setCardHeight] = useState(0);
  const [hasInitialCameraSet, setHasInitialCameraSet] = useState(false);

  const mapRef = useRef<MapView>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const isAppActive = useAppActive();
  const { isAllowed: canShowUser, isLocating, locate } = useMyLocation();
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
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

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
              const { location } = payload;
              const id = payload.transport_unit_id;
              if (
                id == null ||
                location?.latitude == null ||
                location?.longitude == null
              )
                return;

              setBuses((prev) => {
                const isNewBus = !prev[id];
                return {
                  ...prev,
                  [id]: {
                    id,
                    latitude: location.latitude,
                    longitude: location.longitude,
                    trip: payload.trip,
                    receivedAt: Date.now(),
                    isLive: true,
                    isNew: isNewBus,
                  },
                };
              });

              if (mounted) {
                setTimeout(() => {
                  setBuses((prevBuses) => ({
                    ...prevBuses,
                    [id]: { ...prevBuses[id], isNew: false },
                  }));
                }, 1000);
              }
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

  useEffect(() => {
    if (!hasInitialCameraSet && !selectedBusId) {
      const busList = Object.values(buses);
      if (busList.length > 0) {
        const firstBus = busList[0];
        setTimeout(() => {
          mapRef.current?.animateCamera(
            {
              center: {
                latitude: firstBus.latitude,
                longitude: firstBus.longitude,
              },
              zoom: 14,
            },
            { duration: 1000 }
          );
          setHasInitialCameraSet(true);
        }, 300);
      }
    }
  }, [buses, hasInitialCameraSet, selectedBusId]);

  const busList = useMemo(() => Object.values(buses), [buses]);
  const totalBuses = busList.filter((bus) => bus.isLive).length;
  const selectedBus = selectedBusId ? buses[selectedBusId] : null;

  useEffect(() => {
    if (selectedBusId && selectedBus) {
      setTimeout(() => {
        mapRef.current?.animateCamera(
          {
            center: {
              latitude: selectedBus.latitude,
              longitude: selectedBus.longitude,
            },
            zoom: 17,
          },
          { duration: 1000 }
        );
      }, 100);
    }
  }, [
    selectedBus?.latitude,
    selectedBus?.longitude,
    selectedBusId,
    selectedBus,
  ]);

  const handleSelectBus = useCallback(
    (busId: string | number) => {
      const bus = buses[busId];
      if (!bus) return;

      setSelectedBusId(busId);

      setTimeout(() => {
        mapRef.current?.animateCamera(
          {
            center: {
              latitude: bus.latitude,
              longitude: bus.longitude,
            },
            zoom: 17,
          },
          { duration: 800 }
        );
      }, 100);
    },
    [buses]
  );

  const handleCloseBusInfo = useCallback(() => {
    setSelectedBusId(null);
  }, []);

  const handleLocateMe = useCallback(async () => {
    const position = await locate();
    if (!position) return;

    // Otherwise the next bus position would take the camera away.
    setSelectedBusId(null);
    setHasInitialCameraSet(true);

    setTimeout(() => {
      mapRef.current?.animateCamera(
        { center: position, zoom: 16 },
        { duration: 800 }
      );
    }, 100);
  }, [locate]);

  return (
    <Animated.View
      style={{ opacity: fadeAnim }}
      className="flex-1 bg-neutral-50"
    >
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={{ flex: 1 }}
        initialRegion={{
          latitude: -6.7134,
          longitude: -79.9084,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        showsUserLocation={canShowUser}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        mapPadding={{
          top: 100,
          right: 20,
          bottom: selectedBus ? CARD_BOTTOM + cardHeight : 120,
          left: 20,
        }}
      >
        {busList.map((bus) => (
          <AnimatedBusMarker
            key={String(bus.id)}
            bus={bus}
            isSelected={selectedBusId === bus.id}
            onPress={() => handleSelectBus(bus.id)}
          />
        ))}
      </MapView>

      <View className="absolute top-12 left-4 right-4">
        <Card className="bg-white/95 backdrop-blur rounded-2xl px-4 py-3 shadow-lg border-0">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center">
              <View
                className={`w-3 h-3 rounded-full mr-2 ${
                  isLive
                    ? "bg-green-500"
                    : connection === "lost"
                      ? "bg-red-500"
                      : "bg-amber-500"
                }`}
              />
              <Text className="text-base font-bold text-neutral-900">
                {connection === "lost"
                  ? "Sin conexión. Reintentando…"
                  : connection === "connecting"
                    ? "Conectando…"
                    : isSearching && busList.length === 0
                      ? "Buscando buses…"
                      : totalBuses === 1
                        ? "1 bus activo"
                        : `${totalBuses} buses activos`}
              </Text>
            </View>
            {isLive && (
              <View className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            )}
          </View>
        </Card>
      </View>

      <Pressable
        onPress={handleLocateMe}
        disabled={isLocating}
        accessibilityRole="button"
        accessibilityLabel="Ver mi ubicación"
        className="absolute top-32 right-4 w-12 h-12 rounded-full bg-white items-center justify-center"
        style={{
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.15,
          shadowRadius: 4,
          elevation: 4,
        }}
      >
        {isLocating ? (
          <ActivityIndicator size="small" color="#2563eb" />
        ) : (
          <MaterialIcons
            name={canShowUser ? "my-location" : "location-disabled"}
            size={24}
            color={canShowUser ? "#2563eb" : "#737373"}
          />
        )}
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="absolute bottom-28 left-0"
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 12,
          minWidth: SCREEN_WIDTH,
        }}
      >
        {busList.map((bus) => (
          <BusChip
            key={String(bus.id)}
            bus={bus}
            isSelected={selectedBusId === bus.id}
            onPress={() => handleSelectBus(bus.id)}
          />
        ))}

        {isLive && !isSearching && busList.length === 0 && !schedulesLoading && (
          <Card className="bg-white/95 rounded-2xl px-4 py-3 shadow-md">
            <Text className="text-neutral-600 font-medium">
              No hay buses disponibles
            </Text>
          </Card>
        )}
      </ScrollView>

      {selectedBus && (
        <BusInfoCard
          bus={selectedBus}
          onClose={handleCloseBusInfo}
          onHeight={setCardHeight}
        />
      )}

      {isLive &&
        !isSearching &&
        !serviceActive &&
        !schedulesLoading &&
        !schedulesError &&
        busList.length === 0 && (
          <View className="absolute bottom-44 left-4 right-4">
            <Card className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
              <Text className="text-amber-800 font-medium text-center">
                ⏰ Servicio fuera de horario
              </Text>
            </Card>
          </View>
        )}

      {isLive && schedulesError && (
        <View className="absolute bottom-44 left-4 right-4">
          <Card className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
            <Text className="text-red-800 font-medium text-center">
              ⚠️ Error cargando horarios
            </Text>
          </Card>
        </View>
      )}
    </Animated.View>
  );
}
