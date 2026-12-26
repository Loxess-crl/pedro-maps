import {
  BROADCAST_HOST,
  BROADCAST_KEY,
  BROADCAST_PORT,
  BROADCAST_SECURE,
} from "@/config/config";
import { ApiRoutes } from "@/constants/apiRoutes";
import axiosClient from "@/services/axiosClient";

export type TripStatus = "on_route" | "stopped" | "off_route" | "off_schedule";

export type TripArrival = {
  stop_id: number;
  name: string;
  distance_m: number;
  eta_s: number;
};

export type Trip = {
  plate: string | null;
  capacity: number | null;
  route: string | null;
  status: TripStatus;
  /** null while it cannot be estimated, empty after the last stop. */
  arrivals: TripArrival[] | null;
};

export type LocationPayload = {
  location: {
    latitude: number;
    longitude: number;
    speed?: number | null;
    heading?: number | null;
  };
  transport_unit_id: number | string;
  timestamp: string;
  trip?: Trip | null;
};

export type EventNotificationPayload = {
  event_id: number;
  message: string;
};

type ActiveConnection<T> = {
  id: number;
  channelName: string;
  onMessage: (payload: T) => void;
  onConnectionChange?: (connected: boolean) => void;
};

let ws: WebSocket | null = null;
let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
let activeConnection: ActiveConnection<unknown> | null = null;
let connectionSequence = 0;
let reconnectAttempt = 0;

const buildWSUrl = () => {
  if (!BROADCAST_HOST || !BROADCAST_KEY || !Number.isFinite(BROADCAST_PORT)) {
    throw new Error(
      "Missing or invalid EXPO_PUBLIC_BROADCAST_HOST, EXPO_PUBLIC_BROADCAST_PORT or EXPO_PUBLIC_BROADCAST_KEY."
    );
  }

  const protocol = BROADCAST_SECURE ? "wss" : "ws";
  return `${protocol}://${BROADCAST_HOST}:${BROADCAST_PORT}/app/${BROADCAST_KEY}?protocol=7&client=js&version=8.4.0-rc2&flash=false`;
};

const clearHeartbeat = () => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
};

const clearReconnect = () => {
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }
};

const parsePayload = (value: unknown): unknown => {
  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const isCurrentConnection = (connection: ActiveConnection<unknown>) =>
  activeConnection?.id === connection.id;

const scheduleReconnect = (connection: ActiveConnection<unknown>) => {
  if (!isCurrentConnection(connection) || reconnectTimeout) return;

  const delay = Math.min(1000 * 2 ** reconnectAttempt, 15000);
  reconnectAttempt += 1;
  console.log(`🔄 WS reconectará en ${delay} ms`);

  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    if (!isCurrentConnection(connection)) return;

    void openPrivateChannel(connection).catch((error) => {
      console.log("Error reconectando WebSocket:", error);
      scheduleReconnect(connection);
    });
  }, delay);
};

const openPrivateChannel = async <T,>(
  connection: ActiveConnection<T>
): Promise<WebSocket> => {
  const socket = new WebSocket(buildWSUrl());
  ws = socket;

  let subscriptionSettled = false;
  let resolveSubscription!: (socket: WebSocket) => void;
  let rejectSubscription!: (error: Error) => void;
  const subscription = new Promise<WebSocket>((resolve, reject) => {
    resolveSubscription = resolve;
    rejectSubscription = reject;
  });

  const subscriptionTimeout = setTimeout(() => {
    if (subscriptionSettled) return;
    subscriptionSettled = true;
    rejectSubscription(
      new Error(`Timeout subscribing to ${connection.channelName}`)
    );
    socket.close();
  }, 15000);

  let waitingForPong = false;
  const handleLost = () => {
    if (
      ws !== socket ||
      !isCurrentConnection(connection as ActiveConnection<unknown>)
    ) {
      return;
    }
    ws = null;
    clearHeartbeat();
    connection.onConnectionChange?.(false);
    scheduleReconnect(connection as ActiveConnection<unknown>);
  };

  socket.onopen = () => {
    if (!isCurrentConnection(connection as ActiveConnection<unknown>)) {
      socket.close();
      return;
    }

    clearHeartbeat();
    heartbeatInterval = setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return;
      // Leaving the WiFi can keep the socket open but deaf for minutes.
      if (waitingForPong) {
        handleLost();
        socket.close();
        return;
      }
      waitingForPong = true;
      socket.send(JSON.stringify({ event: "pusher:ping", data: {} }));
    }, 15000);
  };

  socket.onmessage = async (message) => {
    waitingForPong = false;
    let frame: any;
    try {
      frame = JSON.parse(message.data);
    } catch {
      return;
    }

    if (frame.event === "pusher:ping") {
      socket.send(JSON.stringify({ event: "pusher:pong", data: {} }));
      return;
    }

    if (frame.event === "pusher:connection_established") {
      try {
        const connectionData = parsePayload(frame.data) as
          | { socket_id?: string }
          | null;
        if (!connectionData?.socket_id) {
          throw new Error("WebSocket did not provide a socket_id");
        }

        const { data: authData } = await axiosClient.post(
          ApiRoutes.BROADCAST_AUTH,
          {
            socket_id: connectionData.socket_id,
            channel_name: connection.channelName,
          }
        );

        socket.send(
          JSON.stringify({
            event: "pusher:subscribe",
            data: { channel: connection.channelName, auth: authData.auth },
          })
        );
      } catch (error: any) {
        if (!subscriptionSettled) {
          subscriptionSettled = true;
          clearTimeout(subscriptionTimeout);
          rejectSubscription(
            new Error(error?.message || "WebSocket authorization failed")
          );
        }
        socket.close();
      }
      return;
    }

    if (
      frame.event === "pusher_internal:subscription_succeeded" &&
      frame.channel === connection.channelName
    ) {
      reconnectAttempt = 0;
      connection.onConnectionChange?.(true);
      if (!subscriptionSettled) {
        subscriptionSettled = true;
        clearTimeout(subscriptionTimeout);
        resolveSubscription(socket);
      }
      return;
    }

    if (frame.event === "pusher:error") {
      console.log("WebSocket protocol error:", frame.data ?? frame);
      if (!subscriptionSettled) {
        subscriptionSettled = true;
        clearTimeout(subscriptionTimeout);
        rejectSubscription(
          new Error(`WebSocket subscription failed for ${connection.channelName}`)
        );
        socket.close();
      }
      return;
    }

    if (
      typeof frame.event !== "string" ||
      frame.event.startsWith("pusher:") ||
      frame.event.startsWith("pusher_internal:") ||
      frame.event.startsWith("client-")
    ) {
      return;
    }

    const isLocationEvent =
      connection.channelName === "private-LocationChannel" &&
      frame.event.endsWith("NewLocationReceived");
    const isNotificationEvent =
      connection.channelName === "private-EventChannel" &&
      frame.event.endsWith("NewEventReceived");

    if (!isLocationEvent && !isNotificationEvent) return;

    const payload = parsePayload(frame.data);
    if (payload != null) connection.onMessage(payload as T);
  };

  socket.onerror = () => {
    if (!subscriptionSettled) {
      subscriptionSettled = true;
      clearTimeout(subscriptionTimeout);
      rejectSubscription(
        new Error(`WebSocket connection failed for ${connection.channelName}`)
      );
    }
    socket.close();
  };

  socket.onclose = () => {
    clearTimeout(subscriptionTimeout);
    if (!subscriptionSettled) {
      subscriptionSettled = true;
      rejectSubscription(
        new Error(
          `WebSocket closed before subscribing to ${connection.channelName}`
        )
      );
    }

    handleLost();
  };

  return subscription;
};

export async function connectToPrivateChannel<T = LocationPayload>(
  channelName: string,
  onMessage: (payload: T) => void,
  onConnectionChange?: (connected: boolean) => void
): Promise<WebSocket> {
  disconnectWS();

  const connection: ActiveConnection<T> = {
    id: ++connectionSequence,
    channelName,
    onMessage,
    onConnectionChange,
  };
  activeConnection = connection as ActiveConnection<unknown>;
  reconnectAttempt = 0;
  onConnectionChange?.(false);

  try {
    return await openPrivateChannel(connection);
  } catch (error) {
    scheduleReconnect(connection as ActiveConnection<unknown>);
    throw error;
  }
}

export function disconnectWS() {
  activeConnection = null;
  clearReconnect();
  clearHeartbeat();

  if (ws) {
    const socket = ws;
    ws = null;
    try {
      socket.close();
    } catch {}
  }
}
