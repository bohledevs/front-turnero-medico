import { defineConfig, devices } from "@playwright/test";

// Pruebas end to end contra el back real (Spring Boot + MySQL) a través del front compilado.
// El front se sirve con `vite preview` y su proxy /api apunta al back (ver docs/PRUEBAS-E2E.md).
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // Cada prueba crea sus propios datos (especialidad, médico, agenda y paciente),
  // así que todas pueden correr a la vez, también las de un mismo archivo.
  fullyParallel: true,
  workers: process.env.E2E_WORKERS
    ? Number(process.env.E2E_WORKERS)
    : CI
      ? 4
      : "50%",
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI
    ? [["github"], ["list"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:4173",
    // El turnero trabaja con horarios de Buenos Aires: el navegador también.
    timezoneId: "America/Argentina/Buenos_Aires",
    locale: "es-AR",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "api", testDir: "e2e/api" },
    {
      name: "escritorio",
      testDir: "e2e/ui",
      testIgnore: /movil\.spec\.js/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1366, height: 860 },
      },
    },
    {
      name: "movil",
      testDir: "e2e/ui",
      testMatch: /movil\.spec\.js/,
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
});
