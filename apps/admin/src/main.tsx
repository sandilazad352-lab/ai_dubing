import React from "react";
import ReactDOM from "react-dom/client";

function Admin() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 32, color: "#111" }}>
      <h1>AVD Admin</h1>
      <p>Internal admin tools (analytics, support actions, voice catalog management) live here.</p>
      <p>Scaffold only — connect to <code>/api/v1/analytics/*</code> with an admin JWT to populate.</p>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Admin />
  </React.StrictMode>,
);
