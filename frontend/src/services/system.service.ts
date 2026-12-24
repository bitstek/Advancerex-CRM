import { apiRequest } from "./http";

export interface HealthResponse {
  success: boolean;
  data: {
    status: string;
    service: string;
    timestamp: string;
  };
}

export function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health");
}
