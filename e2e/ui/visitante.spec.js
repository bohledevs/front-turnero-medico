import { test, expect } from "../support/fixtures.js";
import { CLAVE, horariosLibres, nombreCompleto } from "../support/api.js";
import { abrirPerfil, botonHorario, hora } from "../support/ui.js";

// Consigna (UVA 4 y TPO): home con listado y categorías, BrowserRouter con ruta dinámica
// (useParams), navegación sin recarga con Link/NavLink, detalle con imagen y descripción,
// ruta 404 y rutas protegidas.

const navegacion = (page) =>
  page.getByRole("navigation", { name: "Navegación principal" });

test("inicio: categorías y profesionales; la búsqueda lleva al directorio sin recargar", async ({
  page,
  escenario,
}) => {
  const { especialidad, medico } = escenario;
  await page.goto("/");
  await expect(
    page.locator(".home-doctors .doctor-card").first(),
  ).toBeVisible();
  const select = page.locator("#home-specialty");
  await expect(
    select.locator("option", { hasText: especialidad.nombre }),
  ).toHaveCount(1);

  // Marca en window: si la página se recargara, desaparecería.
  await page.evaluate(() => (window.__sinRecarga = true));
  await select.selectOption({ label: especialidad.nombre });
  await page.getByRole("button", { name: /Buscar turno/ }).click();
  await expect(page).toHaveURL(
    `/profesionales?especialidadId=${especialidad.id}`,
  );
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);

  await navegacion(page).getByRole("link", { name: "Inicio" }).click();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => window.__sinRecarga)).toBe(true);
});

test("directorio: filtra por especialidad y por nombre, y limpia los filtros", async ({
  page,
  escenario,
}) => {
  const { especialidad, medico } = escenario;
  await page.goto("/profesionales");
  await expect(page.locator(".doctor-card").first()).toBeVisible();

  await page
    .getByLabel("Especialidad", { exact: true })
    .selectOption({ label: especialidad.nombre });
  await expect(page).toHaveURL(new RegExp(`especialidadId=${especialidad.id}`));
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);
  await expect(page.getByText("1 resultado", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Limpiar filtros" }).click();
  await expect(page).toHaveURL("/profesionales");
  await page.getByPlaceholder("Buscar por nombre…").fill(medico.nombre);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`nombre=${medico.nombre}`));
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);
});

test("perfil del médico (ruta dinámica): foto, descripción, matrícula y horarios; reservar pide ingresar", async ({
  page,
  escenario,
}) => {
  const { medico, paciente, especialidad } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);

  // Desde el directorio, con el enlace de la tarjeta.
  await page.goto("/profesionales?especialidadId=" + especialidad.id);
  await page
    .locator(".doctor-card")
    .getByRole("link", { name: /Ver disponibilidad/ })
    .click();
  await expect(page).toHaveURL(`/profesionales/${medico.id}`);

  await abrirPerfil(page, medico.id, fecha);
  const perfil = page.locator(".profile-card");
  await expect(perfil.locator("h1")).toHaveText(nombreCompleto(medico));
  await expect(perfil).toContainText(especialidad.nombre);
  await expect(perfil).toContainText("Matrícula " + medico.matriculaNacional);
  await expect(perfil).toContainText(medico.descripcion);
  const foto = perfil.getByAltText("Foto de " + nombreCompleto(medico));
  await expect(foto).toBeVisible();
  expect(await foto.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  await expect(
    botonHorario(page, hora(slots[0].fechaHoraInicio)),
  ).toBeVisible();
  // Sin sesión se invita a ingresar y, al hacerlo, se vuelve al mismo perfil.
  await page
    .locator(".inline-callout")
    .getByRole("link", { name: /Ingresar/ })
    .click();
  await expect(page).toHaveURL("/ingresar");
  await page.getByLabel("Correo electrónico").fill(paciente.email);
  await page.getByLabel("Contraseña").fill(CLAVE);
  await page.locator("form button.button").click();
  await expect(page).toHaveURL(`/profesionales/${medico.id}?fecha=${fecha}`);
});

test("rutas: página 404, perfil inexistente y rutas protegidas que piden ingresar", async ({
  page,
}) => {
  await page.goto("/una-ruta-que-no-existe");
  await expect(
    page.getByRole("heading", { name: "No encontramos esta página" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/profesionales/999999999");
  await expect(
    page.getByRole("heading", { name: "Profesional no encontrado" }),
  ).toBeVisible();

  for (const ruta of [
    "/mis-turnos",
    "/carrito",
    "/agenda",
    "/administracion",
  ]) {
    await page.goto(ruta);
    await expect(page).toHaveURL("/ingresar");
  }
});
