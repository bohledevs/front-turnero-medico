import { test, expect } from "../support/fixtures.js";
import {
  API_URL,
  CLAVE,
  esperarStatus,
  horariosLibres,
  llamar,
  login,
  nuevoDni,
  uid,
} from "../support/api.js";

// Consigna: registro (nombre, mail, contraseña, nombre y apellido), login con mail y contraseña,
// JWT, autorización por rol y códigos de respuesta correctos.

test("registro: 201 con datos válidos, 400 con errores por campo y 409 con un email ya usado", async ({
  escenario,
}) => {
  const u = uid();
  const valido = {
    dni: nuevoDni(),
    nombre: "Lara",
    apellido: "Registro" + u,
    email: `registro.${u.toLowerCase()}@turnera.test`,
    password: CLAVE,
    fechaNacimiento: "1995-03-20",
  };
  const creado = esperarStatus(
    await llamar("/auth/register", { method: "POST", body: valido }),
    201,
  );
  expect(creado).toMatchObject({
    nombre: "Lara",
    email: valido.email,
    rol: "PACIENTE",
  });
  expect(creado).not.toHaveProperty("password");

  const invalido = await llamar("/auth/register", {
    method: "POST",
    body: {
      ...valido,
      dni: "12",
      email: "sin-arroba",
      fechaNacimiento: "2999-01-01",
    },
  });
  esperarStatus(invalido, 400);
  expect(Object.keys(invalido.data.fieldErrors)).toEqual(
    expect.arrayContaining(["dni", "email", "fechaNacimiento"]),
  );

  // El email es único en todo el sistema: ni otro paciente ni el de un médico.
  esperarStatus(
    await llamar("/auth/register", {
      method: "POST",
      body: { ...valido, dni: nuevoDni(), email: valido.email.toUpperCase() },
    }),
    409,
  );
  esperarStatus(
    await llamar("/auth/register", {
      method: "POST",
      body: { ...valido, dni: nuevoDni(), email: escenario.medico.email },
    }),
    409,
  );
});

test("login: 200 con JWT y cookie HttpOnly, 401 con clave incorrecta y 400 sin email", async ({
  escenario,
}) => {
  const { paciente } = escenario;
  const ok = await llamar("/auth/login", {
    method: "POST",
    body: { email: paciente.email, password: CLAVE },
  });
  const data = esperarStatus(ok, 200);
  expect(data).toMatchObject({
    id: paciente.id,
    rol: "PACIENTE",
    tokenType: "Bearer",
  });
  expect(data.token.split(".")).toHaveLength(3);
  expect(data.expiresIn).toBeGreaterThan(0);
  const cookies = ok.headers.getSetCookie().join("\n");
  expect(cookies).toMatch(/turnera_sesion=[^;]+;/);
  expect(cookies).toMatch(/HttpOnly/i);

  esperarStatus(
    await llamar("/auth/login", {
      method: "POST",
      body: { email: paciente.email, password: "OtraClave2026" },
    }),
    401,
  );
  esperarStatus(
    await llamar("/auth/login", {
      method: "POST",
      body: { email: "", password: CLAVE },
    }),
    400,
  );
});

test("sesión por cookie: /auth/me, protección CSRF y cierre de sesión", async ({
  playwright,
  escenario,
}) => {
  const { paciente, medico } = escenario;
  // Contexto con cookies, como el navegador.
  const navegador = await playwright.request.newContext({
    baseURL: API_URL + "/",
  });
  try {
    const ingreso = await navegador.post("auth/login", {
      data: { email: paciente.email, password: CLAVE },
    });
    expect(ingreso.status()).toBe(200);
    const me = await navegador.get("auth/me");
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({ id: paciente.id, rol: "PACIENTE" });
    expect(await me.json()).not.toHaveProperty("token");

    const cookies = await navegador.storageState();
    const xsrf = cookies.cookies.find((c) => c.name === "XSRF-TOKEN")?.value;
    expect(xsrf, "el back entrega la cookie XSRF-TOKEN").toBeTruthy();

    const { slots } = await horariosLibres(medico.id);
    const item = {
      doctor: { id: medico.id },
      fechaHoraInicio: slots[0].fechaHoraInicio,
    };
    // Con la cookie de sesión pero sin el header CSRF, el pedido se rechaza.
    const sinCsrf = await navegador.post("carrito/items", { data: item });
    expect(sinCsrf.status()).toBe(403);
    const conCsrf = await navegador.post("carrito/items", {
      data: item,
      headers: { "X-XSRF-TOKEN": xsrf },
    });
    expect(conCsrf.status()).toBe(201);

    const salida = await navegador.post("auth/logout", {
      headers: { "X-XSRF-TOKEN": xsrf },
    });
    expect(salida.status()).toBe(204);
    expect((await navegador.get("auth/me")).status()).toBe(401);
  } finally {
    await navegador.dispose();
  }
});

test("autorización: 401 sin sesión y 403 con un rol que no corresponde", async ({
  escenario,
}) => {
  const { paciente, medico } = escenario;
  esperarStatus(await llamar("/turnos"), 401);
  esperarStatus(await llamar("/carrito"), 401);
  esperarStatus(
    await llamar("/admin/especialidades", {
      method: "POST",
      token: paciente.token,
      body: { nombre: "No debería crearse " + uid() },
    }),
    403,
  );
  esperarStatus(
    await llamar("/turnos/reservar", {
      method: "POST",
      token: medico.token,
      body: {
        doctor: { id: medico.id },
        fechaHoraInicio: "2030-01-07T10:00:00",
      },
    }),
    403,
  );
  esperarStatus(await llamar("/carrito", { token: medico.token }), 403);
  esperarStatus(
    await llamar("/turnos", { token: "token.invalido.firma" }),
    401,
  );
  // El médico sí entra a su agenda.
  esperarStatus(await llamar("/turnos", { token: medico.token }), 200);
  // Un JWT sigue siendo válido mientras la cuenta exista y no venza.
  const otra = await login(paciente.email);
  esperarStatus(await llamar("/turnos", { token: otra.token }), 200);
});
