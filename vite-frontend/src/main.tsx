import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import router from "./Rute";
import { koristiMock } from "./mocks/mockPostavka";

async function enableMocking() {
  // Samo u razvojnom načinu i samo ako je uključen prekidač "Koristi mock podatke".
  if (!koristiMock()) {
    return;
  }

  const { worker } = await import("./mocks/browser");

  await worker.start({
    onUnhandledFrame: "bypass",
  });
}

const rootElement = document.getElementById("root");
if (rootElement) {
  enableMocking().then(() => {
    ReactDOM.createRoot(rootElement).render(
      <React.StrictMode>
        <RouterProvider router={router} />
      </React.StrictMode>,
    );
  });
} else {
  console.error("Root element not found");
}
