import { useCallback, useEffect, useState } from "react";

import { getHealth } from "../services/system.service";

type HealthStatus = "loading" | "online" | "offline";

interface HealthState {
  status: HealthStatus;
  timestamp?: string;
  error?: string;
}

export function useBackendHealth() {
  const [state, setState] = useState<HealthState>({ status: "loading" });

  const refresh = useCallback(async () => {
    setState({ status: "loading" });

    try {
      const response = await getHealth();
      setState({ status: "online", timestamp: response.data.timestamp });
    } catch (error) {
      setState({
        status: "offline",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh };
}
