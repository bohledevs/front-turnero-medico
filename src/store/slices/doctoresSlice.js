import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api } from "../../services/api.js";
import { esPedidoVigente, llamarApi } from "../errores.js";

// Slice de médicos:
// - data: el listado que usan inicio, directorio, agenda y administración.
// - selected: el perfil que se está viendo en /profesionales/:id.
// - operacion*: las altas y las agendas que guarda el administrador.

// dispatch(listarDoctores()) trae todos; dispatch(listarDoctores({ especialidadId, nombre })) filtra.
export const listarDoctores = createAsyncThunk(
  "doctores/listar",
  llamarApi((filtros = {}, signal) => api.doctors(filtros, signal)),
);

// Mismo pedido con el nombre que usa el directorio al buscar.
export const buscarDoctores = listarDoctores;

// GET /api/doctores/{id}
export const obtenerDoctorPorId = createAsyncThunk(
  "doctores/obtenerPorId",
  llamarApi((id, signal) => api.doctorById(id, signal)),
);

// POST /api/admin/doctores
export const crearDoctor = createAsyncThunk(
  "doctores/crear",
  llamarApi((datos) => api.createDoctor(datos)),
);

// PUT /api/admin/doctores/{id}/horarios
export const reemplazarAgendaDoctor = createAsyncThunk(
  "doctores/reemplazarAgenda",
  llamarApi(({ doctorId, horarios }) =>
    api.replaceSchedule(doctorId, horarios),
  ),
);

// data y selected arrancan en null: "todavía no se pidió". Así la pantalla muestra
// "Cargando…" desde el primer render y no un "no hay resultados" que dura un instante.
const initialState = {
  data: null,
  loading: false,
  error: null,
  requestId: null,
  selected: null,
  selectedLoading: false,
  selectedError: null,
  selectedRequestId: null,
  operacionLoading: false,
  operacionError: null,
};

const doctoresSlice = createSlice({
  name: "doctores",
  initialState,
  reducers: {
    limpiarDoctorSeleccionado: (state) => {
      state.selected = null;
      state.selectedError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Listado. Si llegan dos respuestas, solo cuenta la del último pedido.
      .addCase(listarDoctores.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.requestId = action.meta?.requestId ?? null;
      })
      .addCase(listarDoctores.fulfilled, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.data = action.payload;
        state.requestId = null;
      })
      .addCase(listarDoctores.rejected, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.requestId = null;
        if (action.meta?.aborted) return;
        state.error = action.payload || action.error;
      })

      // Perfil de un médico.
      .addCase(obtenerDoctorPorId.pending, (state, action) => {
        state.selectedLoading = true;
        state.selectedError = null;
        state.selectedRequestId = action.meta?.requestId ?? null;
      })
      .addCase(obtenerDoctorPorId.fulfilled, (state, action) => {
        if (!esPedidoVigente(state.selectedRequestId, action)) return;
        state.selectedLoading = false;
        state.selected = action.payload;
        state.selectedRequestId = null;
      })
      .addCase(obtenerDoctorPorId.rejected, (state, action) => {
        if (!esPedidoVigente(state.selectedRequestId, action)) return;
        state.selectedLoading = false;
        state.selectedRequestId = null;
        if (action.meta?.aborted) return;
        state.selected = null;
        state.selectedError = action.payload || action.error;
      })

      // Alta de médico.
      .addCase(crearDoctor.pending, (state) => {
        state.operacionLoading = true;
        state.operacionError = null;
      })
      .addCase(crearDoctor.fulfilled, (state, action) => {
        state.operacionLoading = false;
        if (state.data) state.data.push(action.payload);
      })
      .addCase(crearDoctor.rejected, (state, action) => {
        state.operacionLoading = false;
        state.operacionError = action.payload || action.error;
      })

      // Agenda semanal.
      .addCase(reemplazarAgendaDoctor.pending, (state) => {
        state.operacionLoading = true;
        state.operacionError = null;
      })
      .addCase(reemplazarAgendaDoctor.fulfilled, (state) => {
        state.operacionLoading = false;
      })
      .addCase(reemplazarAgendaDoctor.rejected, (state, action) => {
        state.operacionLoading = false;
        state.operacionError = action.payload || action.error;
      });
  },
});

export const { limpiarDoctorSeleccionado } = doctoresSlice.actions;

// Siempre la misma lista vacía: un [] nuevo en cada lectura haría renderizar de más.
const SIN_DOCTORES = [];

export const selectDoctores = (state) => state.doctores.data ?? SIN_DOCTORES;
export const selectDoctoresLoading = (state) =>
  state.doctores.loading ||
  (state.doctores.data === null && !state.doctores.error);
export const selectDoctoresError = (state) => state.doctores.error;
export const selectDoctorSeleccionado = (state) => state.doctores.selected;
export const selectDoctorSeleccionadoLoading = (state) =>
  state.doctores.selectedLoading;
export const selectDoctorSeleccionadoError = (state) =>
  state.doctores.selectedError;
export const selectOperacionDoctoresLoading = (state) =>
  state.doctores.operacionLoading;

export default doctoresSlice.reducer;
