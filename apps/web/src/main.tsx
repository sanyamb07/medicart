import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App";
import { StorefrontProvider } from "./hooks/useStorefront";
import { MarketProvider } from "./hooks/useMarket";
import { ToastProvider } from "./components/Toast";

// The deploy's commit id. Being in the entry chunk, it gives every deploy a
// new entry file name, so an entry cached wrongly at the edge during one
// rollout (Pages serving index.html before the file exists) can never stick.
document.documentElement.dataset.build = import.meta.env.VITE_BUILD_REV ?? "dev";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <StorefrontProvider>
        <MarketProvider>
        <BrowserRouter>
          <ToastProvider>
            <App />
          </ToastProvider>
        </BrowserRouter>
        </MarketProvider>
      </StorefrontProvider>
    </QueryClientProvider>
  </StrictMode>,
);
