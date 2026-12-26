export interface Event {
  id: number;
  description: string;
  expires_at: string | null;
  name: string;
  severity: SeverityLevel;
  start_at: string;
}

export const severityLevels = ["L", "M", "H", "C"] as const;
export type SeverityLevel = (typeof severityLevels)[number];
