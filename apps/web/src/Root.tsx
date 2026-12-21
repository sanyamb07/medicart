import { StrictMode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import App from "./App";
import { StorefrontProvider } from "./hooks/useStorefront";
import { MarketProvider } from "./hooks/useMarket";
import { ToastProvider } from "./components/Toast";

// Everything around the router, shared by the browser and the prerender build.
export default function Root({ client, Router }: { client: QueryClient; Router: React.ComponentType<{ children: React.ReactNode }> }) {
  return (
    <StrictMode>
      <QueryClientProvider client={client}>
        <StorefrontProvider>
          <MarketProvider>
            <Router>
              <ToastProvider>
                <App />
              </ToastProvider>
            </Router>
          </MarketProvider>
        </StorefrontProvider>
      </QueryClientProvider>
    </StrictMode>
  );
}
