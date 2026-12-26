import { useFetch } from "@/hooks/useFetch";
import { Schedule } from "@/interfaces/schedule.interface";
import { getSchedules } from "@/services/scheduleService";
import { convertDatesInObject } from "@/utils/functions";
import { format } from "date-fns";
import { useCallback, useMemo } from "react";

interface Params {
  start_date: string;
  end_date: string;
  route_id?: number;
}

export const useSchedule = (params: Params) =>
  useFetch(
    useCallback(async () => {
      const result = await getSchedules({ ...params });
      return convertDatesInObject(result.data) as Schedule[];
    }, [params])
  );

export function useTodaySchedule() {
  // Local date: toISOString() is UTC and gives tomorrow after 19:00 in Peru.
  const day = format(new Date(), "yyyy-MM-dd");
  const params = useMemo(() => ({ start_date: day, end_date: day }), [day]);

  return useSchedule(params);
}
