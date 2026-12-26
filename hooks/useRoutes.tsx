import { useFetch } from "@/hooks/useFetch";
import { getRoutes } from "@/services/routeService";
import { useCallback } from "react";

interface Params {
  search?: string;
  perPage?: number;
}

export const useRoutes = (params: Params) =>
  useFetch(
    useCallback(async () => (await getRoutes({ ...params })).data.data, [params])
  );
