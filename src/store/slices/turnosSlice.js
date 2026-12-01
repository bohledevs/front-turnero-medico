import { createAsyncThunk, createSlice, isAnyOf } from "@reduxjs/toolkit";
import { api } from "../../services/api.js";
import { esPedidoVigente, llamarApi } from "../errores.js";
import { cerrarSesion, iniciarSesion, sesionVencida } from "./authSlice.js";

// Slice de turnos: disponibilidad de un médico, reserva, listado de "Mis turnos" / "Agenda",
// cambios de estado y sobreturnos. Los filtros del listado viven en filtrosTurnosSlice.

// GET /api/turnos/disponibles?doctorId&fecha
export const consultarDisponibilidad = createAsyncThunk(
  "turnos/consultarDisponibilidad",
  llamarApi((filtros, signal) => api.availability(filtros, signal)),
);

// POST /api/turnos/reservar
export const reservarTurno = createAsyncThunk(
  "turnos/reservar",
  llamarApi((datos) => api.reserve(datos)),
);

// GET /api/turnos con filtros, orden y paginación.
export const listarTurnos = createAsyncThunk(
  "turnos/listar",
  llamarApi((filtros, signal) => api.appointments(filtros, signal)),
);

// PATCH /api/turnos/{id}/estado
export const cambiarEstadoTurno = createAsyncThunk(
  "turnos/cambiarEstado",
  llamarApi(({ id, datos }) => api.changeStatus(id, datos)),
);

// POST /api/turnos/sobreturno
export const crearSobreturno = createAsyncThunk(
  "turnos/crearSobreturno",
  llamarApi((datos) => api.extraAppointment(datos)),
);

// data y disponibilidad en null significan "todavía no se pidió" (ver doctoresSlice).
const initialState = {
  data: null,
  loading: false,
  error: null,
  requestId: null,
  disponibilidad: null,
  disponibilidadLoading: false,
  disponibilidadError: null,
  disponibilidadRequestId: null,
  reserva: null,
  reservaLoading: false,
  reservaError: null,
  operacionLoading: false,
  operacionError: null,
};

const turnosSlice = createSlice({
  name: "turnos",
  initialState,
  reducers: {
    limpiarErrorReserva: (state) => {
      state.reservaError = null;
    },
    limpiarTurnos: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      // Disponibilidad: al cambiar de fecha rápido solo cuenta la última respuesta.
      .addCase(consultarDisponibilidad.pending, (state, action) => {
        state.disponibilidadLoading = true;
        state.disponibilidadError = null;
        state.disponibilidadRequestId = action.meta?.requestId ?? null;
      })
      .addCase(consultarDisponibilidad.fulfilled, (state, action) => {
        if (!esPedidoVigente(state.disponibilidadRequestId, action)) return;
        state.disponibilidadLoading = false;
        state.disponibilidad = action.payload;
        state.disponibilidadRequestId = null;
      })
      .addCase(consultarDisponibilidad.rejected, (state, action) => {
        if (!esPedidoVigente(state.disponibilidadRequestId, action)) return;
        state.disponibilidadLoading = false;
        state.disponibilidadRequestId = null;
        if (action.meta?.aborted) return;
        state.disponibilidadError = action.payload || action.error;
      })

      // Reserva: el horario reservado deja de figurar como libre.
      .addCase(reservarTurno.pending, (state) => {
        state.reservaLoading = true;
        state.reservaError = null;
      })
      .addCase(reservarTurno.fulfilled, (state, action) => {
        state.reservaLoading = false;
        state.reserva = action.payload;
        if (state.disponibilidad) {
          state.disponibilidad = state.disponibilidad.filter(
            (slot) => slot.fechaHoraInicio !== action.payload.fechaHoraInicio,
          );
        }
      })
      .addCase(reservarTurno.rejected, (state, action) => {
        state.reservaLoading = false;
        state.reservaError = action.payload || action.error;
      })

      // Listado de turnos.
      .addCase(listarTurnos.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.requestId = action.meta?.requestId ?? null;
      })
      .addCase(listarTurnos.fulfilled, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.data = action.payload;
        state.requestId = null;
      })
      .addCase(listarTurnos.rejected, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.requestId = null;
        if (action.meta?.aborted) return;
        state.error = action.payload || action.error;
      })

      // Cambio de estado: se actualiza el turno en el listado sin volver a pedirlo.
      .addCase(cambiarEstadoTurno.pending, (state) => {
        state.operacionLoading = true;
        state.operacionError = null;
      })
      .addCase(cambiarEstadoTurno.fulfilled, (state, action) => {
        state.operacionLoading = false;
        if (state.data?.content) {
          state.data.content = state.data.content.map((turno) =>
            turno.id === action.payload.id ? action.payload : turno,
          );
        }
      })
      .addCase(cambiarEstadoTurno.rejected, (state, action) => {
        state.operacionLoading = false;
        state.operacionError = action.payload || action.error;
      })

      // Sobreturno.
      .addCase(crearSobreturno.pending, (state) => {
        state.operacionLoading = true;
        state.operacionError = null;
      })
      .addCase(crearSobreturno.fulfilled, (state) => {
        state.operacionLoading = false;
      })
      .addCase(crearSobreturno.rejected, (state, action) => {
        state.operacionLoading = false;
        state.operacionError = action.payload || action.error;
      })

      // Al iniciar, cerrar o vencer la sesión, el próximo usuario no ve los turnos del anterior.
      // Se hace en el reducer y no en un efecto: un efecto del AuthProvider corre después de los
      // de la pantalla y borraría el pedido que esa pantalla acaba de lanzar.
      .addMatcher(
        isAnyOf(iniciarSesion.fulfilled, cerrarSesion.pending, sesionVencida),
        () => initialState,
      );
  },
});

export const { limpiarErrorReserva, limpiarTurnos } = turnosSlice.actions;

const SIN_HORARIOS = [];

export const selectTurnos = (state) => state.turnos.data;
export const selectTurnosLoading = (state) =>
  state.turnos.loading || (state.turnos.data === null && !state.turnos.error);
export const selectTurnosError = (state) => state.turnos.error;
export const selectDisponibilidad = (state) =>
  state.turnos.disponibilidad ?? SIN_HORARIOS;
export const selectDisponibilidadLoading = (state) =>
  state.turnos.disponibilidadLoading ||
  (state.turnos.disponibilidad === null && !state.turnos.disponibilidadError);
export const selectDisponibilidadError = (state) =>
  state.turnos.disponibilidadError;
export const selectReservaLoading = (state) => state.turnos.reservaLoading;
export const selectReservaError = (state) => state.turnos.reservaError;
export const selectOperacionTurnosLoading = (state) =>
  state.turnos.operacionLoading;

export default turnosSlice.reducer;
