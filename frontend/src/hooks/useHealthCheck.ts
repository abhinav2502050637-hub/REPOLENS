import { useCallback, useEffect, useState } from "react";
import { repoService } from "../services/repoService";

export type HealthState = "checking" | "online" | "offline";

export function useHealthCheck() {
  const [health, setHealth] = useState<HealthState>("checking");

  const refreshHealth = useCallback(async () => {
    try {
      const res = await repoService.checkHealth();
      setHealth(res.status === "ok" ? "online" : "offline");
    } catch {
      setHealth("offline");
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => {
      void refreshHealth();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refreshHealth]);

  return { health, refreshHealth };
}
