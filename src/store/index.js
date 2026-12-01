import { configureStore } from "@reduxjs/toolkit";
import favoritosReducer from "./slices/favoritosSlice";
import filtrosTurnosReducer from "./slices/filtrosTurnosSlice";
import authReducer from "./slices/authSlice";
import doctoresReducer from "./slices/doctoresSlice";
import especialidadesReducer from "./slices/especialidadesSlice";
import turnosReducer from "./slices/turnosSlice";
import carritoReducer from "./slices/carritoSlice";
import {
  descartarFavoritosCompartidos,
  guardarFavoritos,
} from "./favoritosStorage";

descartarFavoritosCompartidos();

// Los favoritos arrancan sin dueño: al cargar la página todavía no sabemos quién está logueado
// (la sesión se recupera desde la cookie). AuthProvider carga la lista de esa cuenta cuando se sabe.

// Store único: acá vive todo el estado global de la app.
// Cada slice es una porción: sesión, favoritos, filtros de turnos y los datos que vienen de la API
// (médicos, especialidades, turnos y carrito, cargados con createAsyncThunk).
// Los filtros de turnos no se guardan en el navegador: duran mientras la pestaña esté abierta.
// La sesión tampoco: al recargar se recupera desde la cookie HttpOnly con restaurarSesion.
export const store = configureStore({
  reducer: {
    auth: authReducer,
    favoritos: favoritosReducer,
    filtrosTurnos: filtrosTurnosReducer,
    doctores: doctoresReducer,
    especialidades: especialidadesReducer,
    turnos: turnosReducer,
    carrito: carritoReducer,
  },
});

// Cada vez que cambian los favoritos, los guardamos en el navegador bajo la clave de su dueño.
// Los cambios de otros slices (por ejemplo, los filtros) no escriben nada.
let favoritosGuardados = store.getState().favoritos;
store.subscribe(() => {
  const favoritos = store.getState().favoritos;
  if (favoritos === favoritosGuardados) return;
  favoritosGuardados = favoritos;
  guardarFavoritos(favoritos.duenio, favoritos.items);
});
