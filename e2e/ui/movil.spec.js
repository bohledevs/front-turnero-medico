import { test, expect } from "../support/fixtures.js";
import { CLAVE, horariosLibres, nombreCompleto } from "../support/api.js";
import { abrirPerfil, botonHorario, hora, ingresar } from "../support/ui.js";

// Consigna (maquetado): la aplicación se usa en un celular sin desbordes horizontales.

const sinDesborde = (page) =>
  page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );

test("celular: menú, directorio, perfil y reserva completa", async ({
  page,
  escenario,
}) => {
  const { medico, paciente, especialidad } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const hhmm = hora(slots[0].fechaHoraInicio);

  await page.goto("/");
  expect(await sinDesborde(page)).toBe(true);
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Profesionales" })
    .click();
  await expect(page).toHaveURL("/profesionales");
  await page
    .getByLabel("Especialidad", { exact: true })
    .selectOption({ label: especialidad.nombre });
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);
  expect(await sinDesborde(page)).toBe(true);

  await ingresar(page, paciente.email, CLAVE);
  await abrirPerfil(page, medico.id, fecha);
  expect(await sinDesborde(page)).toBe(true);
  await botonHorario(page, hhmm).click();
  await page.getByRole("button", { name: /Confirmar reserva/ }).click();
  await expect(page).toHaveURL("/mis-turnos");
  await expect(
    page.getByText("Tu turno se reservó correctamente"),
  ).toBeVisible();
  expect(await sinDesborde(page)).toBe(true);
});
