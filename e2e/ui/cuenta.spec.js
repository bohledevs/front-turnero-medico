import { test, expect } from "../support/fixtures.js";
import { CLAVE, nuevoDni, uid } from "../support/api.js";
import { cerrarSesion, ingresar } from "../support/ui.js";

// Consigna: registro e ingreso con JWT, sesión que sobrevive a una recarga (cookie HttpOnly),
// cierre de sesión y rutas protegidas por rol.

test("registro: valida el formulario, crea la cuenta y permite ingresar", async ({
  page,
}) => {
  const u = uid();
  const email = `ui.${u.toLowerCase()}@turnera.test`;
  await page.goto("/registro");
  const campo = (nombre) => page.locator(`form [name="${nombre}"]`);
  await campo("nombre").fill("Ulises");
  await campo("apellido").fill("Interfaz" + u);
  await campo("dni").fill(nuevoDni());
  await campo("fechaNacimiento").fill("1992-08-15");
  await campo("email").fill(email);
  await campo("password").fill(CLAVE);
  await campo("confirmPassword").fill("OtraClave2026");
  await page.locator("form button.button").click();
  await expect(page.getByText("Repetí la misma contraseña.")).toBeVisible();
  await expect(page).toHaveURL("/registro");

  await campo("confirmPassword").fill(CLAVE);
  await page.locator("form button.button").click();
  await expect(page).toHaveURL("/ingresar");
  await expect(
    page.getByText("Tu cuenta está lista. Ya podés ingresar."),
  ).toBeVisible();

  await ingresar(page, email, CLAVE);
  await expect(page).toHaveURL("/mis-turnos");
  await expect(page.locator(".user-mini strong")).toHaveText("Ulises");
});

test("registro: un email que ya usa otra cuenta muestra el error del back", async ({
  page,
  escenario,
}) => {
  await page.goto("/registro");
  const campo = (nombre) => page.locator(`form [name="${nombre}"]`);
  await campo("nombre").fill("Repetido");
  await campo("apellido").fill("Email");
  await campo("dni").fill(nuevoDni());
  await campo("fechaNacimiento").fill("1990-01-01");
  await campo("email").fill(escenario.medico.email);
  await campo("password").fill(CLAVE);
  await campo("confirmPassword").fill(CLAVE);
  await page.locator("form button.button").click();
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await expect(page).toHaveURL("/registro");
});

test("ingreso: rechaza una clave incorrecta, la sesión sobrevive a F5 y se cierra", async ({
  page,
  escenario,
}) => {
  const { paciente } = escenario;
  await page.goto("/ingresar");
  await page.getByLabel("Correo electrónico").fill(paciente.email);
  await page.getByLabel("Contraseña").fill("ClaveIncorrecta2026");
  await page.locator("form button.button").click();
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await expect(page).toHaveURL("/ingresar");

  await ingresar(page, paciente.email, CLAVE);
  await expect(page).toHaveURL("/mis-turnos");
  await expect(page.locator(".user-mini strong")).toHaveText(paciente.nombre);

  // El JWT viaja en una cookie HttpOnly: el JavaScript no lo ve y la sesión sigue tras recargar.
  const visibleParaJs = await page.evaluate(() => document.cookie);
  expect(visibleParaJs).not.toContain("turnera_sesion");
  await page.reload();
  await expect(page.locator(".user-mini strong")).toHaveText(paciente.nombre);
  await expect(page).toHaveURL("/mis-turnos");

  await cerrarSesion(page);
  await page.reload();
  await expect(page.locator(".login-link")).toBeVisible();
  await page.goto("/mis-turnos");
  await expect(page).toHaveURL("/ingresar");
});

test("roles: un paciente no entra a la agenda ni a administración", async ({
  page,
  escenario,
}) => {
  await ingresar(page, escenario.paciente.email, CLAVE);
  for (const ruta of ["/agenda", "/administracion"]) {
    await page.goto(ruta);
    await expect(
      page.getByRole("heading", {
        name: "Este espacio pertenece a otro perfil",
      }),
    ).toBeVisible();
  }
  const menu = page.getByRole("navigation", { name: "Navegación principal" });
  await expect(menu.getByRole("link", { name: "Mis turnos" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Administración" })).toHaveCount(
    0,
  );
});
