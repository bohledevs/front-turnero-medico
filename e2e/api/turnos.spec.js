import { test, expect } from "../support/fixtures.js";
import {
  cambiarEstado,
  esperarStatus,
  horariosLibres,
  llamar,
  nombreCompleto,
  registrarPaciente,
  reservar,
  sumarDias,
  hoyBA,
} from "../support/api.js";

// Consigna: la reserva (checkout del TPO) valida la disponibilidad ("stock"), no permite
// doble asignación, cancelación con reglas y panel del médico.

test("reserva: descuenta la disponibilidad y dos reservas simultáneas no ocupan el mismo horario", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const otro = await registrarPaciente();
  const { fecha, slots } = await horariosLibres(medico.id);
  const inicio = slots[0].fechaHoraInicio;

  const [a, b] = await Promise.all([
    reservar(paciente, medico.id, inicio),
    reservar(otro, medico.id, inicio),
  ]);
  expect([a.status, b.status].sort()).toEqual([201, 409]);
  const turno = (a.status === 201 ? a : b).data;
  const reservo = a.status === 201 ? paciente : otro;
  expect(turno).toMatchObject({
    doctor: { id: medico.id },
    // El turno trae los nombres: el front no necesita pedir médicos ni pacientes aparte.
    doctorNombre: nombreCompleto(medico),
    especialidad: escenario.especialidad.nombre,
    pacienteNombre: nombreCompleto(reservo),
    fechaHoraInicio: inicio,
    estado: "RESERVADO",
  });

  const despues = esperarStatus(
    await llamar(`/turnos/disponibles?doctorId=${medico.id}&fecha=${fecha}`),
    200,
  );
  expect(despues.map((s) => s.fechaHoraInicio)).not.toContain(inicio);
  // El resto de los horarios del día siguen libres.
  for (const libre of slots.slice(1)) {
    expect(despues.map((s) => s.fechaHoraInicio)).toContain(
      libre.fechaHoraInicio,
    );
  }
});

test("reserva: 400 en el pasado o fuera de la agenda, 404 con un médico inexistente", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  esperarStatus(
    await reservar(paciente, medico.id, sumarDias(hoyBA(), -2) + "T10:00:00"),
    400,
  );
  // 08:10 no coincide con ningún turno de 30 minutos de la agenda.
  esperarStatus(
    await reservar(paciente, medico.id, sumarDias(hoyBA(), 2) + "T08:10:00"),
    400,
  );
  // 23:00 está fuera del horario de atención.
  esperarStatus(
    await reservar(paciente, medico.id, sumarDias(hoyBA(), 2) + "T23:00:00"),
    400,
  );
  esperarStatus(
    await reservar(paciente, 999999999, sumarDias(hoyBA(), 2) + "T10:00:00"),
    404,
  );
});

test("cancelación del paciente: pide motivo, libera el horario y otro paciente puede tomarlo", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const inicio = slots[0].fechaHoraInicio;
  const turno = esperarStatus(await reservar(paciente, medico.id, inicio), 201);

  esperarStatus(
    await cambiarEstado(paciente, turno.id, "CANCELADO_PACIENTE"),
    400,
  );
  const cancelado = esperarStatus(
    await cambiarEstado(
      paciente,
      turno.id,
      "CANCELADO_PACIENTE",
      "No puedo asistir",
    ),
    200,
  );
  expect(cancelado.estado).toBe("CANCELADO_PACIENTE");
  // Un turno cancelado ya no cambia de estado.
  esperarStatus(
    await cambiarEstado(paciente, turno.id, "CANCELADO_PACIENTE", "Otra vez"),
    409,
  );

  const libres = esperarStatus(
    await llamar(`/turnos/disponibles?doctorId=${medico.id}&fecha=${fecha}`),
    200,
  );
  expect(libres.map((s) => s.fechaHoraInicio)).toContain(inicio);
  const otro = await registrarPaciente();
  esperarStatus(await reservar(otro, medico.id, inicio), 201);
});

test("privacidad: cada paciente ve solo sus turnos y GET /turnos/{id} ajeno da 403", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const otro = await registrarPaciente();
  const { slots } = await horariosLibres(medico.id);
  const turno = esperarStatus(
    await reservar(paciente, medico.id, slots[0].fechaHoraInicio),
    201,
  );

  expect(
    esperarStatus(
      await llamar("/turnos/" + turno.id, { token: paciente.token }),
      200,
    ),
  ).toMatchObject({ id: turno.id, paciente: { id: paciente.id } });
  esperarStatus(
    await llamar("/turnos/" + turno.id, { token: otro.token }),
    403,
  );
  esperarStatus(
    await llamar("/turnos/999999999", { token: paciente.token }),
    404,
  );

  const propios = esperarStatus(
    await llamar("/turnos", { token: paciente.token }),
    200,
  );
  expect(propios.content.map((t) => t.id)).toContain(turno.id);
  const ajenos = esperarStatus(
    await llamar("/turnos", { token: otro.token }),
    200,
  );
  expect(ajenos.content.map((t) => t.id)).not.toContain(turno.id);
  // Un paciente no puede cancelar el turno de otro.
  esperarStatus(
    await cambiarEstado(otro, turno.id, "CANCELADO_PACIENTE", "Intento ajeno"),
    403,
  );
});

test("agenda del médico: filtros, confirmación y reglas temporales de ATENDIDO", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const { fecha, slots } = await horariosLibres(medico.id);
  const turno = esperarStatus(
    await reservar(paciente, medico.id, slots[0].fechaHoraInicio),
    201,
  );

  const filtrado = esperarStatus(
    await llamar(
      `/turnos?estado=RESERVADO&fechaDesde=${fecha}T00:00:00&fechaHasta=${fecha}T23:59:59&sort=fechaHoraInicio,asc`,
      { token: medico.token },
    ),
    200,
  );
  expect(filtrado.content.map((t) => t.id)).toEqual([turno.id]);
  expect(filtrado.totalElements).toBe(1);

  const confirmado = esperarStatus(
    await cambiarEstado(medico, turno.id, "CONFIRMADO"),
    200,
  );
  expect(confirmado.estado).toBe("CONFIRMADO");
  // Todavía no terminó: no se puede marcar como atendido ni ausente.
  esperarStatus(await cambiarEstado(medico, turno.id, "ATENDIDO"), 409);
  esperarStatus(
    await cambiarEstado(medico, turno.id, "AUSENTE", "No vino"),
    409,
  );
  // El paciente no puede confirmar su propio turno.
  esperarStatus(await cambiarEstado(paciente, turno.id, "CONFIRMADO"), 403);
});

test("sobreturno: el médico lo crea con justificación; sin ella responde 400", async ({
  escenario,
}) => {
  const { medico, paciente } = escenario;
  const fecha = sumarDias(hoyBA(), 3);
  const base = {
    paciente: { id: paciente.id },
    fechaHoraInicio: fecha + "T21:00:00",
    fechaHoraFin: fecha + "T21:20:00",
  };
  esperarStatus(
    await llamar("/turnos/sobreturno", {
      method: "POST",
      token: medico.token,
      body: { ...base, justificacionSobreturned: "" },
    }),
    400,
  );
  const sobreturno = esperarStatus(
    await llamar("/turnos/sobreturno", {
      method: "POST",
      token: medico.token,
      body: { ...base, justificacionSobreturned: "Control urgente" },
    }),
    201,
  );
  expect(sobreturno).toMatchObject({
    doctor: { id: medico.id },
    paciente: { id: paciente.id },
    esSobreturned: true,
    justificacionSobreturned: "Control urgente",
  });
  // El paciente lo ve en sus turnos.
  const propios = esperarStatus(
    await llamar("/turnos?fechaDesde=" + fecha + "T00:00:00", {
      token: paciente.token,
    }),
    200,
  );
  expect(propios.content.map((t) => t.id)).toContain(sobreturno.id);
});
