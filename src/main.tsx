import React from "react";
import ReactDOM from "react-dom/client";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import App from "./App";
import { authStorage } from "./backend";
import "./index.css";

const url = import.meta.env.VITE_CONVEX_URL;
const convex = url ? new ConvexReactClient(url) : null;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {convex ? (
      <ConvexAuthProvider client={convex} storage={authStorage}>
        <App />
      </ConvexAuthProvider>
    ) : (
      <main className="auth-main">
        <p>
          IssuDesk needs a Convex deployment. Set VITE_CONVEX_URL and VITE_CONVEX_SITE_URL to
          connect it.
        </p>
      </main>
    )}
  </React.StrictMode>,
);
