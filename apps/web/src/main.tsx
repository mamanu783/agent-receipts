import "@rainbow-me/rainbowkit/styles.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./ui/theme.css";

import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { WagmiProvider } from "wagmi";

import { App } from "./app/App.js";
import { CrashPage } from "./ui/CrashPage.js";
import { config } from "./wagmi.js";

const queryClient = new QueryClient();

// RainbowKit's own theme, in the app's ink and white: 17.31:1 for the button text.
const theme = lightTheme({ accentColor: "#191A23", accentColorForeground: "#FFFFFF", borderRadius: "medium", fontStack: "system" });

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root not found");
}

createRoot(container).render(
  <React.StrictMode>
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={theme}>
          <CrashPage>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </CrashPage>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  </React.StrictMode>,
);
