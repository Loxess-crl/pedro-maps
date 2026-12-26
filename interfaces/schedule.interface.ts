export interface Schedule {
  id: number;
  t_start: string;
  t_end: string;
  sh_type: string;
  sh_date: string | null;
  sh_weekday: number | null;
  sh_description: string;
  route_id: number;
  transport_unit_id: number;
  route: Route;
  transport_unit: TransportUnit | null;
}

export interface Route {
  id: number;
  name: string;
  description: string;
  points: Point[];
  bus_stop_points?: BusStopPoint[];
  created_at: Date;
  updated_at: Date;
}

export interface Point {
  latitude: string;
  longitude: string;
  id?: number;
  route_id?: number;
}

export interface BusStopPoint {
  id: number;
  name: string;
  latitude: string;
  longitude: string;
  route_id: number;
}

export interface TransportUnit {
  id: number;
  plate: string;
  model: string;
  status: string;
  capacity: number;
  created_at: string;
  updated_at: string;
}
