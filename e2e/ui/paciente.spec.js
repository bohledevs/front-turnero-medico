import { test, expect } from "../support/fixtures.js";
import {
  CLAVE,
  horariosLibres,
  nombreCompleto,
  registrarPaciente,
} from "../support/api.js";
import {
  abrirPerfil,
  botonHorario,
  cerrarSesion,
  hora,
  ingresar,
} from "../support/ui.js";

// Consigna: carrito (agregar y quitar), checkout (reserva que descuenta la disponibilidad),
// mis turnos con cancelación y favoritos guardados con Redux.

test("carrito: agregar un horario desde el perfil, verlo con el médico y quitarlo", async ({
  page,
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const hhmm = hora(slots[0].fechaHoraInicio);
  await ingresar(page, paciente.email, CLAVE);
  await abrirPerfil(page, medico.id, fecha);
  await botonHorario(page, hhmm).click();
  const agregar = page.getByRole("button", { name: "Agregar al carrito" });
  await expect(agregar).toBeEnabled();
  await agregar.click();

  await expect(page).toHaveURL("/carrito");
  const item = page.locator(".cart-item");
  await expect(item).toHaveCount(1);
  await expect(item.locator("h2")).toHaveText(nombreCompleto(medico));
  await expect(item).toContainText(hhmm);
  const enlaceCarrito = page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: /Mi carrito/ });
  await expect(enlaceCarrito.locator(".nav-badge")).toHaveText("1");

  // Guardar en el carrito no reserva: el horario sigue libre.
  await abrirPerfil(page, medico.id, fecha);
  await botonHorario(page, hhmm).click();
  await expect(
    page.getByRole("button", { name: "Ya está en el carrito" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Volver" }).click();

  await enlaceCarrito.click();
  await page.getByRole("button", { name: /Quitar turno del carrito/ }).click();
  await expect(page.getByText("Tu carrito está vacío")).toBeVisible();
  await expect(enlaceCarrito.locator(".nav-badge")).toHaveCount(0);
});

test("reserva (checkout): confirma el turno, desaparece de la disponibilidad y se cancela con motivo", async ({
  page,
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const hhmm = hora(slots[0].fechaHoraInicio);
  await ingresar(page, paciente.email, CLAVE);
  await abrirPerfil(page, medico.id, fecha);
  await botonHorario(page, hhmm).click();
  await expect(page.locator(".modal")).toContainText(nombreCompleto(medico));
  await page.getByRole("button", { name: /Confirmar reserva/ }).click();

  await expect(page).toHaveURL("/mis-turnos");
  await expect(
    page.getByText("Tu turno se reservó correctamente"),
  ).toBeVisible();
  const fila = page.locator(".appointment-row", {
    hasText: nombreCompleto(medico),
  });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText(hhmm);
  await expect(fila.locator(".status")).toHaveText(/Reservado/);

  // "Stock": el horario reservado ya no se ofrece.
  await abrirPerfil(page, medico.id, fecha);
  await expect(botonHorario(page, hhmm)).toHaveCount(0);

  await page.goto("/mis-turnos");
  await fila.getByRole("button", { name: "Cancelar", exact: true }).click();
  const confirmar = page.getByRole("button", { name: /Confirmar cancelación/ });
  await expect(confirmar).toBeDisabled();
  await page.locator(".modal").getByLabel("Motivo").fill("No puedo asistir");
  await confirmar.click();
  await expect(
    page.getByText("El turno se actualizó correctamente."),
  ).toBeVisible();
  await expect(fila.locator(".status")).toHaveText(/Cancelado por paciente/);

  // Cancelado, el horario vuelve a estar libre.
  await abrirPerfil(page, medico.id, fecha);
  await expect(botonHorario(page, hhmm)).toHaveCount(1);
});

test("favoritos (Redux): se guardan por cuenta y sobreviven a una recarga", async ({
  page,
  escenario,
}) => {
  const { especialidad, medico, paciente } = escenario;
  const otro = await registrarPaciente();
  await ingresar(page, paciente.email, CLAVE);
  await page.goto("/profesionales?especialidadId=" + especialidad.id);
  const tarjeta = page.locator(".doctor-card", {
    hasText: nombreCompleto(medico),
  });
  await tarjeta.getByRole("button", { name: "Agregar a favoritos" }).click();
  await expect(
    tarjeta.getByRole("button", { name: "Quitar de favoritos" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: /Favoritos/ })
    .click();
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);
  await page.reload();
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);

  await cerrarSesion(page);
  await ingresar(page, otro.email, CLAVE);
  await page.goto("/favoritos");
  await expect(page.getByText("Todavía no tenés favoritos")).toBeVisible();
});
