import React, { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import CloudGate from "./cloud/CloudGate";
import "./styles.css";
class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        <h1>Não foi possível mostrar esta tela.</h1>
        <p>
          Atualize a página para tentar novamente. Os dados salvos continuam no
          navegador.
        </p>
        <button onClick={() => location.reload()}>Atualizar</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Boundary>
      <BrowserRouter>
        <CloudGate>
          <App />
        </CloudGate>
      </BrowserRouter>
    </Boundary>
  </React.StrictMode>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("/sw.js").catch(console.error),
  );
