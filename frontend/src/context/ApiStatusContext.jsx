import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { fetchHealthStatus } from "../api/health.js";

const ApiStatusContext = createContext(null);

export function ApiStatusProvider({ children }) {
  const [state, setState] = useState({
    status: "checking", // "checking" | "connected" | "disconnected"
    info: null,
    error: null,
    lastChecked: null,
  });

  const checkHealth = useCallback(async (signal) => {
    setState((prev) => ({ ...prev, status: "checking", error: null }));

    try {
      const data = await fetchHealthStatus(signal);
      if (data?.status === "ok") {
        setState({
          status: "connected",
          info: data,
          error: null,
          lastChecked: new Date(),
        });
      } else {
        setState({
          status: "disconnected",
          info: data,
          error: "Backend returned an unexpected health payload.",
          lastChecked: new Date(),
        });
      }
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
      setState({
        status: "disconnected",
        info: null,
        error: error.message || "Unable to reach Flask API.",
        lastChecked: new Date(),
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth]);

  const value = useMemo(
    () => ({
      ...state,
      recheck: () => checkHealth(),
    }),
    [state, checkHealth]
  );

  return (
    <ApiStatusContext.Provider value={value}>
      {children}
    </ApiStatusContext.Provider>
  );
}

export function useApiStatus() {
  const context = useContext(ApiStatusContext);
  if (!context) {
    throw new Error("useApiStatus must be used within ApiStatusProvider");
  }
  return context;
}
