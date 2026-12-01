// Ayudas compartidas por los thunks que llaman a la API.

// Los errores de la API (ApiError) no se pueden guardar tal cual en Redux: se pasan a un objeto plano
// con lo que muestran las pantallas (mensaje, código HTTP y errores por campo).
export function errorSerializable(error) {
  return {
    message: error?.message || "No se pudo completar la operación.",
    status: error?.status ?? 0,
    fieldErrors: error?.fieldErrors ?? {},
  };
}

// Arma el payload creator de un createAsyncThunk a partir de una llamada a la API.
// - Le pasa la señal del thunk, así promesa.abort() cancela el pedido HTTP.
// - Un pedido cancelado no se marca como error: lo reemplazó otro o la pantalla se cerró.
// - Cualquier otro error llega al reducer como action.payload y a .unwrap() como objeto plano.
export function llamarApi(llamada) {
  return async (argumento, { signal, rejectWithValue }) => {
    try {
      return await llamada(argumento, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      return rejectWithValue(errorSerializable(error));
    }
  };
}

// Compara el pedido que terminó con el último que se lanzó. Las acciones armadas a mano en los
// tests no traen meta: valen como el pedido vigente.
export function esPedidoVigente(idVigente, action) {
  return idVigente === (action.meta?.requestId ?? null);
}
