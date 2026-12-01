import { test, expect } from "../support/fixtures.js";
import {
  crearEspecialidad,
  crearMedico,
  esperarStatus,
  llamar,
  uid,
} from "../support/api.js";

// Consigna: listado alfabético y de categorías, información completa o filtrada,
// detalle con imagen y descripción, GET por id y 404 cuando no existe.

test("médicos: listado alfabético, filtro por especialidad y por nombre", async ({
  admin,
}) => {
  const especialidad = await crearEspecialidad(admin);
  const u = uid();
  // Se crean en orden inverso para comprobar que el back ordena por apellido.
  const zeta = await crearMedico(admin, especialidad.id, {
    nombre: "Zoe" + u,
    apellido: "Zapata" + u,
  });
  const alfa = await crearMedico(admin, especialidad.id, {
    nombre: "Ana" + u,
    apellido: "Alvarez" + u,
  });

  const porEspecialidad = esperarStatus(
    await llamar("/doctores?especialidadId=" + especialidad.id),
    200,
  );
  expect(porEspecialidad.map((d) => d.id)).toEqual([alfa.id, zeta.id]);
  expect(porEspecialidad[0]).toMatchObject({
    especialidadId: especialidad.id,
    especialidadNombre: especialidad.nombre,
  });
  // Los listados públicos no exponen datos de la cuenta.
  expect(porEspecialidad[0]).not.toHaveProperty("password");
  expect(porEspecialidad[0]).not.toHaveProperty("email");

  const porNombre = esperarStatus(
    await llamar(
      "/doctores?nombre=" + encodeURIComponent("zoe" + u.toLowerCase()),
    ),
    200,
  );
  expect(porNombre.map((d) => d.id)).toEqual([zeta.id]);

  // Listado completo: incluye a ambos y respeta el orden alfabético.
  const todos = esperarStatus(await llamar("/doctores"), 200);
  const ids = todos.map((d) => d.id);
  expect(ids.indexOf(alfa.id)).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf(alfa.id)).toBeLessThan(ids.indexOf(zeta.id));
});

test("especialidades (categorías): listado y GET por id con 404 si no existe", async ({
  admin,
}) => {
  const especialidad = await crearEspecialidad(admin);
  const lista = esperarStatus(await llamar("/especialidades"), 200);
  expect(lista).toContainEqual(
    expect.objectContaining({
      id: especialidad.id,
      nombre: especialidad.nombre,
    }),
  );
  expect(
    esperarStatus(await llamar("/especialidades/" + especialidad.id), 200),
  ).toMatchObject({ id: especialidad.id, nombre: especialidad.nombre });
  esperarStatus(await llamar("/especialidades/999999999"), 404);
});

test("detalle del médico por id: foto y descripción; 404 si no existe", async ({
  escenario,
}) => {
  const { medico, especialidad } = escenario;
  const detalle = esperarStatus(await llamar("/doctores/" + medico.id), 200);
  expect(detalle).toMatchObject({
    id: medico.id,
    nombre: medico.nombre,
    apellido: medico.apellido,
    matriculaNacional: medico.matriculaNacional,
    especialidadId: especialidad.id,
    fotoUrl: medico.fotoUrl,
    descripcion: medico.descripcion,
  });
  const noExiste = esperarStatus(await llamar("/doctores/999999999"), 404);
  expect(noExiste.message).toBeTruthy();
});

test("rutas inexistentes de la API responden 404 con un error JSON", async ({
  admin,
}) => {
  // Ruta pública (sin sesión) y ruta protegida (con sesión): ambas 404 en formato JSON, no 500.
  for (const [ruta, token] of [
    ["/auth/no-existe-" + uid().toLowerCase(), undefined],
    ["/no-existe-" + uid().toLowerCase(), admin.token],
  ]) {
    const respuesta = await llamar(ruta, { token });
    const error = esperarStatus(respuesta, 404);
    expect(respuesta.headers.get("content-type")).toContain("application/json");
    expect(error.message).toBeTruthy();
  }
});
