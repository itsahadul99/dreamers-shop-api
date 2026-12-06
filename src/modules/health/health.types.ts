export interface LivenessStatusDto {
  service: string;
  status: "ok";
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessStatusDto {
  status: "ready";
  database: "connected";
  latencyMs: number;
  timestamp: string;
}
