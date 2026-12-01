import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api } from "../../services/api.js";
import { esPedidoVigente, llamarApi } from "../errores.js";

// Slice de especialidades: el listado de inicio, directorio y administración,
// la especialidad consultada por id y las altas del administrador.

// GET /api/especialidades
export const listarEspecialidades = createAsyncThunk(
  "especialidades/listar",
  llamarApi((_, signal) => api.specialties(signal)),
);

// GET /api/especialidades/{id}
export const obtenerEspecialidadPorId = createAsyncThunk(
  "especialidades/obtenerPorId",
  llamarApi((id, signal) => api.specialtyById(id, signal)),
);

// POST /api/admin/especialidades
export const crearEspecialidad = createAsyncThunk(
  "especialidades/crear",
  llamarApi((datos) => api.createSpecialty(datos)),
);

// data en null significa "todavía no se pidió" (ver doctoresSlice).
const initialState = {
  data: null,
  loading: false,
  error: null,
  requestId: null,
  selected: null,
  selectedLoading: false,
  selectedError: null,
  operacionLoading: false,
  operacionError: null,
};

const especialidadesSlice = createSlice({
  name: "especialidades",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(listarEspecialidades.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.requestId = action.meta?.requestId ?? null;
      })
      .addCase(listarEspecialidades.fulfilled, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.data = action.payload;
        state.requestId = null;
      })
      .addCase(listarEspecialidades.rejected, (state, action) => {
        if (!esPedidoVigente(state.requestId, action)) return;
        state.loading = false;
        state.requestId = null;
        if (action.meta?.aborted) return;
        state.error = action.payload || action.error;
      })

      .addCase(obtenerEspecialidadPorId.pending, (state) => {
        state.selectedLoading = true;
        state.selectedError = null;
      })
      .addCase(obtenerEspecialidadPorId.fulfilled, (state, action) => {
        state.selectedLoading = false;
        state.selected = action.payload;
      })
      .addCase(obtenerEspecialidadPorId.rejected, (state, action) => {
        state.selectedLoading = false;
        if (action.meta?.aborted) return;
        state.selected = null;
        state.selectedError = action.payload || action.error;
      })

      .addCase(crearEspecialidad.pending, (state) => {
        state.operacionLoading = true;
        state.operacionError = null;
      })
      .addCase(crearEspecialidad.fulfilled, (state, action) => {
        state.operacionLoading = false;
        if (state.data) state.data.push(action.payload);
      })
      .addCase(crearEspecialidad.rejected, (state, action) => {
        state.operacionLoading = false;
        state.operacionError = action.payload || action.error;
      });
  },
});

const SIN_ESPECIALIDADES = [];

export const selectEspecialidades = (state) =>
  state.especialidades.data ?? SIN_ESPECIALIDADES;
export const selectEspecialidadesLoading = (state) =>
  state.especialidades.loading ||
  (state.especialidades.data === null && !state.especialidades.error);
export const selectEspecialidadesError = (state) => state.especialidades.error;
export const selectEspecialidadSeleccionada = (state) =>
  state.especialidades.selected;
export const selectOperacionEspecialidadesLoading = (state) =>
  state.especialidades.operacionLoading;

export default especialidadesSlice.reducer;
