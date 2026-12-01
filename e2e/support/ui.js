import { expect } from "@playwright/test";

// Ayudas para manejar el front como lo haría una persona.

export async function ingresar(page, email, password) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.locator("form button.button").click();
  await expect(page).not.toHaveURL(/\/ingresar/);
}

export async function cerrarSesion(page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.locator(".login-link")).toBeVisible();
}

// Abre el perfil del médico en una fecha (la ruta acepta ?fecha=AAAA-MM-DD) y espera los horarios.
export async function abrirPerfil(page, doctorId, fecha) {
  await page.goto(
    `/profesionales/${doctorId}` + (fecha ? `?fecha=${fecha}` : ""),
  );
  await expect(page.locator(".profile-card h1")).toBeVisible();
  await expect(page.getByText("Consultando horarios…")).toHaveCount(0);
}

// Botón de un horario por su hora de inicio ("09:30").
export const botonHorario = (page, hhmm) =>
  page.locator(".slots button.slot", { hasText: hhmm });

// Lo que el front muestra de una fecha y hora ISO: "HH:MM".
export const hora = (fechaHora) => fechaHora.slice(11, 16);
