import { test, expect } from "../support/fixtures.js";
import {
  ADMIN,
  CLAVE,
  diaSemana,
  esperarStatus,
  horariosLibres,
  hoyBA,
  nombreCompleto,
  nuevoDni,
  reservar,
  sumarDias,
  uid,
} from "../support/api.js";
import { abrirPerfil, ingresar } from "../support/ui.js";

// Consigna: panel del profesional (agenda, cambios de estado con reglas temporales, sobreturnos)
// y del administrador (alta de lo publicado: especialidades, médicos con foto y agenda semanal).

test("agenda del médico: ve al paciente, confirma el turno y no puede marcarlo atendido antes de tiempo", async ({
  page,
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const turno = esperarStatus(
    await reservar(paciente, medico.id, slots[0].fechaHoraInicio),
    201,
  );

  await ingresar(page, medico.email, CLAVE);
  await expect(page).toHaveURL("/agenda");
  await page.getByLabel("Fecha", { exact: true }).fill(fecha);
  const fila = page.locator(".appointment-row", {
    hasText: "Turno Nº " + turno.id,
  });
  await expect(fila).toContainText(nombreCompleto(paciente));
  await expect(fila).toContainText("Paciente Nº " + paciente.id);
  await expect(fila.locator(".status")).toHaveText(/Reservado/);

  await fila.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page
    .locator(".modal")
    .getByRole("button", { name: /Guardar cambio/ })
    .click();
  await expect(
    page.getByText("El turno se actualizó correctamente."),
  ).toBeVisible();
  await expect(fila.locator(".status")).toHaveText(/Confirmado/);

  // Regla temporal: ATENDIDO solo cuando el turno terminó (el back responde 409).
  await fila.getByRole("button", { name: "Marcar atendido" }).click();
  await page
    .locator(".modal")
    .getByRole("button", { name: /Guardar cambio/ })
    .click();
  await expect(page.locator(".modal [role=alert]")).toBeVisible();
  await page.locator(".modal").getByRole("button", { name: "Volver" }).click();
  await expect(fila.locator(".status")).toHaveText(/Confirmado/);
});

test("sobreturno: el médico lo agrega con justificación y aparece en su agenda", async ({
  page,
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const fecha = sumarDias(hoyBA(), 3);
  await ingresar(page, medico.email, CLAVE);
  await page.getByRole("button", { name: "Agregar sobreturno" }).click();
  const modal = page.locator(".modal");
  await modal.getByLabel("Número de paciente").fill(String(paciente.id));
  // Los campos obligatorios llevan " *" en la etiqueta: "Fecha *".
  await modal.getByLabel("Fecha").fill(fecha);
  await modal.getByLabel("Hora de inicio").fill("21:00");
  await modal.getByLabel("Hora de fin").fill("21:20");
  await modal.getByLabel("Justificación").fill("Control posoperatorio");
  await modal.getByRole("button", { name: "Crear sobreturno" }).click();
  await expect(
    page.getByText("El sobreturno se creó correctamente."),
  ).toBeVisible();

  await page.getByLabel("Fecha", { exact: true }).fill(fecha);
  const fila = page.locator(".appointment-row", { hasText: "Sobreturno" });
  await expect(fila).toContainText(nombreCompleto(paciente));
  await expect(fila).toContainText("Paciente Nº " + paciente.id);
  await expect(fila).toContainText("Control posoperatorio");
});

test("administración: publica especialidad, profesional con foto y agenda; queda reservable", async ({
  page,
}) => {
  const u = uid();
  const especialidad = "Especialidad UI " + u;
  const medico = { nombre: "Iris" + u, apellido: "Interfaz" };
  await ingresar(page, ADMIN.email, ADMIN.password);
  await page.goto("/administracion");
  const secciones = page.getByRole("group", {
    name: "Secciones de administración",
  });
  const modal = page.locator(".modal");

  await secciones.getByRole("button", { name: "Especialidades" }).click();
  await page.getByRole("button", { name: "Agregar especialidad" }).click();
  await modal.locator('[name="nombre"]').fill(especialidad);
  await modal.locator('[name="descripcion"]').fill("Alta desde la interfaz.");
  await modal.getByRole("button", { name: "Guardar" }).click();
  await expect(
    page.getByText("El registro se creó correctamente."),
  ).toBeVisible();
  await expect(
    page.locator(".specialty-card h3", { hasText: especialidad }),
  ).toBeVisible();

  await secciones.getByRole("button", { name: "Profesionales" }).click();
  await page.getByRole("button", { name: "Agregar profesional" }).click();
  const campo = (nombre) => modal.locator(`[name="${nombre}"]`);
  await campo("nombre").fill(medico.nombre);
  await campo("apellido").fill(medico.apellido);
  await campo("dni").fill(nuevoDni());
  await campo("matriculaNacional").fill("UI-" + u);
  await campo("email").fill(`iris.${u.toLowerCase()}@turnera.test`);
  await campo("password").fill(CLAVE);
  await campo("especialidadId").selectOption({ label: especialidad });
  await campo("fotoUrl").fill(
    `https://fotos.turnera.test/ui/${u.toLowerCase()}.jpg`,
  );
  await campo("descripcion").fill(
    "Profesional dado de alta desde administración.",
  );
  await modal.getByRole("button", { name: "Guardar" }).click();
  await expect(
    page.getByText("El registro se creó correctamente."),
  ).toBeVisible();
  const tarjeta = page.locator(".admin-list article", {
    hasText: nombreCompleto(medico),
  });
  await expect(tarjeta).toBeVisible();
  const doctorId = Number(
    (await tarjeta.innerText()).match(/Profesional Nº (\d+)/)[1],
  );

  // Agenda: una franja el día de pasado mañana, de 09:00 a 11:00, turnos de 30 minutos.
  const fecha = sumarDias(hoyBA(), 2);
  await tarjeta.getByRole("button", { name: "Configurar agenda" }).click();
  await page.getByLabel("Día · franja 1").selectOption(diaSemana(fecha));
  await page.getByLabel("Desde").fill("09:00");
  await page.getByLabel("Hasta").fill("11:00");
  await page.getByLabel("Minutos por turno").fill("30");
  const guardar = page.getByRole("button", { name: "Guardar agenda completa" });
  await expect(guardar).toBeDisabled();
  await page.getByLabel(/Entiendo que se reemplazará/).check();
  await guardar.click();
  await expect(page.getByText(/Agenda guardada/)).toBeVisible();

  // El profesional publicado aparece en el directorio con su foto y sus horarios.
  await page.goto("/profesionales?nombre=" + medico.nombre);
  await expect(page.locator(".doctor-card h3")).toHaveText([
    nombreCompleto(medico),
  ]);
  await abrirPerfil(page, doctorId, fecha);
  await expect(page.locator(".slots button.slot")).toHaveText([
    /09:00/,
    /09:30/,
    /10:00/,
    /10:30/,
  ]);
});
