import { ApiRoutes } from "@/constants/apiRoutes";
import { PaginationResponse } from "@/interfaces/response.interface";
import { Route } from "@/interfaces/schedule.interface";
import axiosClient from "./axiosClient";
interface extraParams {
  search?: string;
  perPage?: number;
}

const apiRoute = ApiRoutes.ROUTE;

export const getRoutes = async (extraParams?: extraParams) => {
  const { data } = await axiosClient.get<{ data: PaginationResponse<Route> }>(apiRoute, {
    params: extraParams,
    timeout: 12000,
  });
  return data;
};

export const getRoute = async (id: number) => {
  const { data } = await axiosClient.get<{ data: Route }>(`${apiRoute}/${id}`, { timeout: 12000 });
  return data.data;
};
