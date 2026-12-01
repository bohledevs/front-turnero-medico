import test from "node:test";
import assert from "node:assert/strict";
import doctoresReducer, {
  crearDoctor,
  listarDoctores,
  obtenerDoctorPorId,
  selectDoctores,
  selectDoctoresLoading,
} from "../src/store/slices/doctoresSlice.js";
import especialidadesReducer, {
  crearEspecialidad,
  listarEspecialidades,
  selectEspecialidades,
  selectEspecialidadesLoading,
} from "../src/store/slices/especialidadesSlice.js";
import turnosReducer, {
  limpiarTurnos,
  listarTurnos,
} from "../src/store/slices/turnosSlice.js";
import { errorSerializable, llamarApi } from "../src/store/errores.js";
import {
  cerrarSesion,
  iniciarSesion,
  restaurarSesion,
  sesionVencida,
} from "../src/store/slices/authSlice.js";

const meta = (requestId, extra = {}) => ({ requestId, ...extra });

test("médicos: arranca cargando y guarda el listado", () => {
  let state = doctoresReducer(undefined, { type: "@@init" });
  assert.equal(selectDoctoresLoading({ doctores: state }), true);
  assert.deepEqual(selectDoctores({ doctores: state }), []);

  state = doctoresReducer(state, {
    type: listarDoctores.pending.type,
    meta: meta("a"),
  });
  state = doctoresReducer(state, {
    type: listarDoctores.fulfilled.type,
    payload: [{ id: 1, apellido: "Ríos" }],
    meta: meta("a"),
  });
  assert.equal(selectDoctoresLoading({ doctores: state }), false);
  assert.equal(selectDoctores({ doctores: state }).length, 1);
});

test("médicos: una respuesta vieja no pisa la búsqueda más nueva", () => {
  let state = doctoresReducer(undefined, {
    type: listarDoctores.pending.type,
    meta: meta("vieja"),
  });
  state = doctoresReducer(state, {
    type: listarDoctores.pending.type,
    meta: meta("nueva"),
  });
  state = doctoresReducer(state, {
    type: listarDoctores.fulfilled.type,
    payload: [{ id: 2 }],
    meta: meta("nueva"),
  });
  state = doctoresReducer(state, {
    type: listarDoctores.fulfilled.type,
    payload: [{ id: 1 }, { id: 2 }, { id: 3 }],
    meta: meta("vieja"),
  });
  assert.deepEqual(state.data, [{ id: 2 }]);
});

test("médicos: un pedido cancelado no se muestra como error", () => {
  let state = doctoresReducer(undefined, {
    type: obtenerDoctorPorId.pending.type,
    meta: meta("p"),
  });
  state = doctoresReducer(state, {
    type: obtenerDoctorPorId.rejected.type,
    error: { name: "AbortError" },
    meta: meta("p", { aborted: true }),
  });
  assert.equal(state.selectedLoading, false);
  assert.equal(state.selectedError, null);

  state = doctoresReducer(state, {
    type: obtenerDoctorPorId.pending.type,
    meta: meta("q"),
  });
  state = doctoresReducer(state, {
    type: obtenerDoctorPorId.rejected.type,
    payload: { message: "Médico con id 99 no encontrado", status: 404 },
    meta: meta("q"),
  });
  assert.equal(state.selectedError.status, 404);
});

test("médicos y especialidades: el alta se suma al listado cargado", () => {
  let doctores = doctoresReducer(undefined, {
    type: listarDoctores.fulfilled.type,
    payload: [],
  });
  doctores = doctoresReducer(doctores, {
    type: crearDoctor.fulfilled.type,
    payload: { id: 9 },
  });
  assert.deepEqual(doctores.data, [{ id: 9 }]);
  assert.equal(doctores.operacionLoading, false);

  let especialidades = especialidadesReducer(undefined, { type: "@@init" });
  assert.equal(selectEspecialidadesLoading({ especialidades }), true);
  especialidades = especialidadesReducer(especialidades, {
    type: listarEspecialidades.fulfilled.type,
    payload: [{ id: 1, nombre: "Clínica" }],
  });
  especialidades = especialidadesReducer(especialidades, {
    type: crearEspecialidad.fulfilled.type,
    payload: { id: 2, nombre: "Pediatría" },
  });
  assert.equal(selectEspecialidades({ especialidades }).length, 2);
});

test("turnos: al cambiar de cuenta se descartan los turnos cargados", () => {
  const cargado = () =>
    turnosReducer(undefined, {
      type: listarTurnos.fulfilled.type,
      payload: { content: [{ id: 1 }], totalElements: 1, totalPages: 1 },
    });
  assert.equal(cargado().data.content.length, 1);
  assert.equal(turnosReducer(cargado(), limpiarTurnos()).data, null);
  assert.equal(turnosReducer(cargado(), sesionVencida()).data, null);
  assert.equal(
    turnosReducer(cargado(), { type: cerrarSesion.pending.type }).data,
    null,
  );
  assert.equal(
    turnosReducer(cargado(), {
      type: iniciarSesion.fulfilled.type,
      payload: { id: 2, rol: "PACIENTE" },
    }).data,
    null,
  );
});

test("turnos: restaurar la sesión al recargar no borra un pedido en curso", () => {
  let state = turnosReducer(undefined, {
    type: listarTurnos.pending.type,
    meta: meta("r"),
  });
  state = turnosReducer(state, {
    type: restaurarSesion.fulfilled.type,
    payload: { id: 1, rol: "PACIENTE" },
  });
  state = turnosReducer(state, {
    type: listarTurnos.fulfilled.type,
    payload: { content: [], totalElements: 0, totalPages: 0 },
    meta: meta("r"),
  });
  assert.equal(state.loading, false);
  assert.equal(state.data.totalElements, 0);
});

test("llamarApi pasa la señal y convierte los errores en objetos planos", async () => {
  const controller = new AbortController();
  let señalRecibida;
  const ok = llamarApi((id, signal) => {
    señalRecibida = signal;
    return Promise.resolve({ id });
  });
  const resultado = await ok(5, {
    signal: controller.signal,
    rejectWithValue: (valor) => ({ rechazado: valor }),
  });
  assert.deepEqual(resultado, { id: 5 });
  assert.equal(señalRecibida, controller.signal);

  const falla = llamarApi(() => {
    const error = new Error("El horario ya no está disponible.");
    error.status = 409;
    throw error;
  });
  const rechazo = await falla(undefined, {
    signal: controller.signal,
    rejectWithValue: (valor) => ({ rechazado: valor }),
  });
  assert.deepEqual(rechazo, {
    rechazado: {
      message: "El horario ya no está disponible.",
      status: 409,
      fieldErrors: {},
    },
  });
  assert.deepEqual(errorSerializable(undefined).fieldErrors, {});
});
