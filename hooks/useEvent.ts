import { useFetch } from "@/hooks/useFetch";
import { getEvents } from "@/services/event.Service";
import { useCallback } from "react";

export const useEvents = () =>
  useFetch(useCallback(async () => (await getEvents()).data.data, []));
