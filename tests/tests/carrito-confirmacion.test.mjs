
import test from "node:test";
import assert from "node:assert/strict";
import {
  staticRequest,
  resetStaticState,
} from "../src/services/staticApi.js";

const fecha = "2099-01-05";
const hora = (h) => `${fecha}T${h}:00`;

const paciente = { token: "paciente-1" };
const otroPaciente = { token: "paciente-2" };

function slot(id, inicio, fin) {
  return {
    doctor: { id },
    fechaHoraInicio: hora(inicio),
    fechaHoraFin: hora(fin),
  };
}

function prepararDemo(t) {
  const fixtures = {
    "/data/especialidades.json": [{ id: 1 }],
    "/data/doctores.json": [
      { id: 10 },
      { id: 11 },
      { id: 12 },
    ],
    "/data/pacientes.json": [
      { id: 1 },
      { id: 2 },
    ],
    "/data/cuentas-demo.json": [
      {
        response: {
          id: 1,
          rol: "PACIENTE",
          ...paciente,
        },
      },
      {
        response: {
          id: 2,
          rol: "PACIENTE",
          ...otroPaciente,
        },
      },
    ],
    "/data/disponibilidad.json": [
      slot(10, "09:00", "09:30"),
      slot(11, "09:00", "09:30"),
      slot(12, "09:15", "09:45"),
      slot(11, "09:30", "10:00"),
    ],
    "/data/turnos.json": {
      content: [
        {
          id: 1,
          doctor: { id: 10 },
          paciente: { id: 2 },
          fechaHoraInicio: "2026-10-19T08:00:00",
          fechaHoraFin: "2026-10-19T08:30:00",
          estado: "CANCELADO_PACIENTE",
        },
      ],
    },
  };

  resetStaticState();

  t.mock.method(globalThis, "fetch", async (path) => ({
    ok: true,
    json: async () => structuredClone(fixtures[path]),
  }));

  t.after(resetStaticState);
}

function post(path, session, body) {
  return staticRequest(path, {
    method: "POST",
    session,
    body,
  });
}

function agregar(id, inicio) {
  return post("/carrito/items", paciente, {
    doctor: { id },
    fechaHoraInicio: hora(inicio),
  });
}

function reservar(session, id, inicio) {
  return post("/turnos/reservar", session, {
    doctor: { id },
    fechaHoraInicio: hora(inicio),
  });
}

// PRUEBA 1: Superposiciones y confirmación exitosa.

test("rechaza superposiciones y confirma turnos consecutivos", async (t) => {
  prepararDemo(t);

  await agregar(10, "09:00");

  await assert.rejects(
    agregar(11, "09:00"),
    { status: 409 },
  );

  await assert.rejects(
    agregar(12, "09:15"),
    { status: 409 },
  );

  await agregar(11, "09:30");

  const carrito = await post(
    "/carrito/confirmar",
    paciente,
  );

  assert.equal(carrito.items.length, 0);

  const turnos = await staticRequest("/turnos", {
    session: paciente,
  });

  assert.equal(turnos.totalElements, 2);

  assert.ok(
    turnos.content.every(
      (turno) => turno.estado === "RESERVADO",
    ),
  );
});

// PRUEBA 2: Confirmación conjunta sin reservas parciales.

test("si un turno se ocupa, no confirma ninguna reserva del carrito", async (t) => {
  prepararDemo(t);

  await agregar(10, "09:00");
  await agregar(11, "09:30");

  // Otro paciente reserva uno de los horarios.
  await reservar(otroPaciente, 11, "09:30");

  await assert.rejects(
    post("/carrito/confirmar", paciente),
    { status: 409 },
  );

  const carritos = await staticRequest("/carrito", {
    session: paciente,
  });

  assert.equal(carritos[0].items.length, 2);

  const turnos = await staticRequest("/turnos", {
    session: paciente,
  });

  assert.equal(turnos.totalElements, 0);
});

// PRUEBA 3: Conflictos con reservas existentes.

test("rechaza conflictos con reservas existentes", async (t) => {
  prepararDemo(t);

  await reservar(paciente, 10, "09:00");

  await assert.rejects(
    agregar(11, "09:00"),
    { status: 409 },
  );

  await assert.rejects(
    reservar(paciente, 12, "09:15"),
    { status: 409 },
  );
});
