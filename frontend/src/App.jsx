import { useEffect, useState } from "react";
import { fetchHealthStatus } from "./api/health.js";

function App() {
  const [backendState, setBackendState] = useState({
    status: "checking",
    detail: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchHealthStatus(controller.signal)
      .then((data) => {
        setBackendState({
          status: data.status === "ok" ? "connected" : "error",
          detail: data,
        });
      })
      .catch((error) => {
        if (error.name === "AbortError") {
          return;
        }
        setBackendState({
          status: "unreachable",
          detail: error.message,
        });
      });

    return () => controller.abort();
  }, []);

  return (
    <main className="shell">
      <h1>Indian Sign Language (ISL) Application</h1>
      <p>
        Project foundation is initialized. Application features have not been
        implemented yet.
      </p>
      <p className="status">
        Backend API (<code>/api/health</code>):{" "}
        <strong>{backendState.status}</strong>
      </p>
    </main>
  );
}

export default App;
