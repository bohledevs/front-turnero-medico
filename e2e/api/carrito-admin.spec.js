import { test, expect } from "../support/fixtures.js";
import {
  agendaCompleta,
  cargarAgenda,
  crearEspecialidad,
  crearMedico,
  diaSemana,
  esperarStatus,
  horariosLibres,
  hoyBA,
  llamar,
  nuevoDni,
  registrarPaciente,
  sumarDias,
  uid,
} from "../support/api.js";

// Consigna: carrito (agregar y quitar), y alta de lo publicado por el administrador
// (especialidades, médicos con foto y descripción, agenda) con sus validaciones.

test("carrito: agregar, rechazar duplicados, quitar, sin reservar el horario", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const item = {
    doctor: { id: medico.id },
    fechaHoraInicio: slots[0].fechaHoraInicio,
  };

  esperarStatus(await llamar("/carrito", { token: paciente.token }), 200);
  const carrito = esperarStatus(
    await llamar("/carrito/items", {
      method: "POST",
      token: paciente.token,
      body: item,
    }),
    201,
  );
  expect(carrito.paciente).toEqual({ id: paciente.id });
  expect(carrito.items).toHaveLength(1);
  expect(carrito.items[0]).toMatchObject({
    doctor: { id: medico.id },
    fechaHoraInicio: item.fechaHoraInicio,
  });
  esperarStatus(
    await llamar("/carrito/items", {
      method: "POST",
      token: paciente.token,
      body: item,
    }),
    409,
  );

  // Guardar en el carrito no ocupa el horario.
  const libres = esperarStatus(
    await llamar(`/turnos/disponibles?doctorId=${medico.id}&fecha=${fecha}`),
    200,
  );
  expect(libres.map((s) => s.fechaHoraInicio)).toContain(item.fechaHoraInicio);

  const listado = esperarStatus(
    await llamar("/carrito", { token: paciente.token }),
    200,
  );
  expect(listado).toHaveLength(1);
  expect(
    esperarStatus(
      await llamar("/carrito/" + listado[0].id, { token: paciente.token }),
      200,
    ).id,
  ).toBe(listado[0].id);

  const itemId = carrito.items[0].id;
  const otro = await registrarPaciente();
  expect([403, 404]).toContain(
    (
      await llamar("/carrito/items/" + itemId, {
        method: "DELETE",
        token: otro.token,
      })
    ).status,
  );
  expect([403, 404]).toContain(
    (await llamar("/carrito/" + listado[0].id, { token: otro.token })).status,
  );
  const vacio = esperarStatus(
    await llamar("/carrito/items/" + itemId, {
      method: "DELETE",
      token: paciente.token,
    }),
    200,
  );
  expect(vacio.items).toEqual([]);
  esperarStatus(
    await llamar("/carrito/items/" + itemId, {
      method: "DELETE",
      token: paciente.token,
    }),
    404,
  );
});

test("alta de especialidad: 201, nombre duplicado 409 y nombre vacío 400", async ({
  admin,
}) => {
  const especialidad = await crearEspecialidad(admin);
  esperarStatus(
    await llamar("/admin/especialidades", {
      method: "POST",
      token: admin.token,
      body: { nombre: especialidad.nombre.toLowerCase() },
    }),
    409,
  );
  esperarStatus(
    await llamar("/admin/especialidades", {
      method: "POST",
      token: admin.token,
      body: { nombre: "" },
    }),
    400,
  );
});

test("alta de médico: foto HTTPS y descripción; validaciones y email duplicado", async ({
  admin,
  escenario,
}) => {
  const { especialidad, medico, paciente } = escenario;
  const nuevo = await crearMedico(admin, especialidad.id);
  expect(nuevo).toMatchObject({
    id: expect.any(Number),
    especialidadId: especialidad.id,
    fotoUrl: nuevo.fotoUrl,
    descripcion: nuevo.descripcion,
  });

  const base = {
    dni: nuevoDni(),
    nombre: "Sin",
    apellido: "Alta",
    email: "sin.alta." + Date.now() + "@turnera.test",
    password: "ClaveSegura2026",
    matriculaNacional: "E2E-NO-" + Date.now(),
    especialidadId: especialidad.id,
  };
  const invalido = await llamar("/admin/doctores", {
    method: "POST",
    token: admin.token,
    body: { ...base, fotoUrl: "http://inseguro.test/foto.jpg", nombre: "" },
  });
  esperarStatus(invalido, 400);
  expect(Object.keys(invalido.data.fieldErrors)).toEqual(
    expect.arrayContaining(["fotoUrl", "nombre"]),
  );
  esperarStatus(
    await llamar("/admin/doctores", {
      method: "POST",
      token: admin.token,
      body: { ...base, email: paciente.email },
    }),
    409,
  );
  esperarStatus(
    await llamar("/admin/doctores", {
      method: "POST",
      token: admin.token,
      body: { ...base, especialidadId: 999999999 },
    }),
    404,
  );
  // Un médico ya existente sigue entrando con su clave.
  expect(medico.token).toBeTruthy();
});

// Mismas reglas que el registro de pacientes y que el formulario del front.
test("alta de médico: DNI de 7 u 8 dígitos y teléfono de 6 a 20 dígitos", async ({
  admin,
  escenario,
}) => {
  const u = uid();
  const datos = {
    nombre: "Sin",
    apellido: "Formato",
    email: "dni.invalido." + u.toLowerCase() + "@turnera.test",
    password: "ClaveSegura2026",
    matriculaNacional: "E2E-DNI-" + u,
    especialidadId: escenario.especialidad.id,
  };
  for (const dni of ["1", "DNI-" + u, "123456789"]) {
    const resp = await llamar("/admin/doctores", {
      method: "POST",
      token: admin.token,
      body: { ...datos, dni, telefono: "11-4455" },
    });
    esperarStatus(resp, 400);
    expect(resp.data.fieldErrors).toMatchObject({
      dni: "El DNI debe tener 7 u 8 dígitos numéricos",
      telefono: "El teléfono debe tener entre 6 y 20 dígitos numéricos",
    });
  }
  esperarStatus(
    await llamar("/admin/doctores", {
      method: "POST",
      token: admin.token,
      body: { ...datos, dni: nuevoDni(), telefono: null },
    }),
    201,
  );
});

test("agenda semanal: valida las franjas y genera la disponibilidad del día", async ({
  admin,
}) => {
  const especialidad = await crearEspecialidad(admin);
  const medico = await crearMedico(admin, especialidad.id);
  const fecha = sumarDias(hoyBA(), 2);
  const dia = diaSemana(fecha);

  esperarStatus(
    await llamar(`/admin/doctores/${medico.id}/horarios`, {
      method: "PUT",
      token: admin.token,
      body: [
        {
          diaSemana: dia,
          horaInicio: "12:00:00",
          horaFin: "10:00:00",
          duracionTurnoMinutos: 30,
        },
      ],
    }),
    400,
  );

  // Una sola franja: ese día de 09:00 a 11:00 con turnos de 30 minutos = 4 horarios.
  await cargarAgenda(admin, medico.id, [
    {
      diaSemana: dia,
      horaInicio: "09:00:00",
      horaFin: "11:00:00",
      duracionTurnoMinutos: 30,
    },
  ]);
  const slots = esperarStatus(
    await llamar(`/turnos/disponibles?doctorId=${medico.id}&fecha=${fecha}`),
    200,
  );
  expect(slots.map((s) => s.fechaHoraInicio.slice(11, 16))).toEqual([
    "09:00",
    "09:30",
    "10:00",
    "10:30",
  ]);
  // Otro día de la semana no tiene horarios.
  const siguiente = esperarStatus(
    await llamar(
      `/turnos/disponibles?doctorId=${medico.id}&fecha=${sumarDias(fecha, 1)}`,
    ),
    200,
  );
  expect(siguiente).toEqual([]);

  // Reemplazar la agenda por la completa vuelve a abrir todos los días.
  await cargarAgenda(admin, medico.id, agendaCompleta());
  const completa = esperarStatus(
    await llamar(
      `/turnos/disponibles?doctorId=${medico.id}&fecha=${sumarDias(fecha, 1)}`,
    ),
    200,
  );
  expect(completa.length).toBeGreaterThan(0);
});
