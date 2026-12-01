import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { ADMIN, crearEscenario, login } from "./api.js";

// Las fotos de los médicos de prueba apuntan a https://fotos.turnera.test (el back exige HTTPS).
// El navegador recibe una foto local, así las pruebas no dependen de internet.
const FOTO = fileURLToPath(
  new URL("../../public/images/doctores/lucia-fernandez.jpg", import.meta.url),
);

// Fixtures compartidas:
// - admin: sesión del administrador inicial (una por worker).
// - escenario: datos propios de cada prueba, para poder correrlas todas en paralelo.
export const test = base.extend({
  admin: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(await login(ADMIN.email, ADMIN.password));
    },
    { scope: "worker" },
  ],
  escenario: async ({ admin }, use) => {
    await use(await crearEscenario(admin));
  },
  context: async ({ context }, use) => {
    await context.route("https://fotos.turnera.test/**", (route) =>
      route.fulfill({ path: FOTO, contentType: "image/jpeg" }),
    );
    await use(context);
  },
});

export { expect };
