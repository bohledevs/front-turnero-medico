import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  ShoppingCart,
  Trash2,
} from "lucide-react";

import {
  cargarCarrito,
  limpiarErrorCarrito,
  quitarItemCarrito,
  confirmarCarrito,
} from "../store/slices/carritoSlice.js";
import { listarDoctores, selectDoctores } from "../store/slices/doctoresSlice";

import { formatDate, formatTime, fullName } from "../lib/domain.js";
import DoctorAvatar from "../components/DoctorAvatar";

import {
  Alert,
  EmptyState,
  Loading,
  ResourceError,
} from "../components/Feedback.jsx";

export default function Cart() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [quitandoId, setQuitandoId] = useState(null);

  const { carrito, status, error, mutationStatus, mutationError } = useSelector(
    (state) => state.carrito,
  );

  const items = carrito?.items ?? [];
  // El carrito trae solo el id del médico: el nombre y la especialidad salen del listado.
  const doctors = useSelector(selectDoctores);

  useEffect(() => {
    dispatch(limpiarErrorCarrito());
    const pedido = dispatch(listarDoctores());
    return () => pedido.abort();
  }, [dispatch]);

  // Eliminar un ítem y recibir el carrito actualizado.
  async function quitarTurno(itemId) {
    if (mutationStatus === "loading") return;
    setQuitandoId(itemId);

    try {
      await dispatch(quitarItemCarrito(itemId)).unwrap();
    } catch {
      // El mensaje queda guardado en mutationError.
    } finally {
      setQuitandoId(null);
    }
  }

  function reintentar() {
    dispatch(cargarCarrito());
  }

  async function confirmarTurnos() {
  if (
    items.length === 0 ||
    mutationStatus === "loading"
  ) {
    return;
  }

  const cantidad = items.length;

  try {
    await dispatch(confirmarCarrito()).unwrap();

    navigate("/mis-turnos", {
      replace: true,
      state: {
        bookedCount: cantidad,
      },
    });
  } catch {
    // El mensaje de error queda guardado en mutationError.
    // El carrito se conserva si la confirmación falla.
  }
}
  return (
    <div className="container page cart-page">
      <Link to="/profesionales" className="back-link">
        <ArrowLeft size={17} />
        Volver a profesionales
      </Link>

      <header className="cart-heading">
        <div>
          <span className="eyebrow">TUS PRÓXIMAS CONSULTAS</span>
          <h1>Carrito de turnos</h1>
          <p>
            Revisá los horarios que guardaste antes de realizar tus reservas.
          </p>
        </div>

        <span className="cart-counter">
          <ShoppingCart size={20} />
          {items.length} {items.length === 1 ? "turno" : "turnos"}
        </span>
      </header>

      <Alert>{mutationError}</Alert>

      {status === "loading" || status === "idle" ? (
        <Loading label="Cargando tu carrito…" />
      ) : status === "failed" ? (
        <ResourceError error={{ message: error }} retry={reintentar} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Tu carrito está vacío"
          action={
            <Link to="/profesionales" className="button">
              Explorar profesionales
            </Link>
          }
        >
          Todavía no agregaste ningún horario. Elegí un profesional para
          comenzar.
        </EmptyState>
      ) : (
        <>
          <div className="cart-items">
            {items.map((item) => {
              const doctor = doctors.find(
                (candidate) => candidate.id === item.doctor.id,
              );
              return (
                <article className="cart-item" key={item.id}>
                  {doctor && <DoctorAvatar doctor={doctor} />}
                  <div className="cart-item-content">
                    <span className="eyebrow">
                      {doctor?.especialidadNombre ||
                        "TURNO PENDIENTE DE RESERVA"}
                    </span>

                    <h2>
                      {doctor
                        ? fullName(doctor)
                        : "Profesional Nº " + item.doctor.id}
                    </h2>

                    <p>
                      <CalendarDays size={17} />
                      {formatDate(item.fechaHoraInicio, {
                        weekday: "long",
                        year: "numeric",
                      })}
                    </p>

                    <p>
                      <Clock size={17} />
                      {formatTime(item.fechaHoraInicio)}
                      {" a "}
                      {formatTime(item.fechaHoraFin)}
                      {" · Buenos Aires"}
                    </p>

                    <Link
                      to={`/profesionales/${item.doctor.id}`}
                      className="cart-doctor-link"
                    >
                      Ver profesional y disponibilidad
                    </Link>
                  </div>

                  <button
                    type="button"
                    className="button secondary small cart-remove"
                    disabled={mutationStatus === "loading"}
                    onClick={() => quitarTurno(item.id)}
                    aria-label={`Quitar turno del carrito, ítem ${item.id}`}
                  >
                    <Trash2 size={16} />
                    {quitandoId === item.id ? "Quitando…" : "Quitar turno"}
                  </button>
                </article>
              );
            })}
          </div>


          <div className="cart-notice">
            <strong>Importante sobre tus horarios</strong>

            <p>
              Agregar un turno al carrito no reserva el horario.
              Otro paciente podría reservarlo antes que vos.
              La disponibilidad se verificará nuevamente
              al confirmar todos los turnos.
            </p>

            <p>
              Si alguno de los horarios presenta un conflicto,
              no se realizará ninguna reserva y los turnos
              permanecerán en tu carrito.
            </p>

            <div className="cart-actions">
              <button
                type="button"
                className="button"
                disabled={
                  mutationStatus === "loading" ||
                  items.length === 0
                }
                onClick={confirmarTurnos}
              >
                <CalendarDays size={18} />

                {mutationStatus === "loading" && quitandoId === null
                  ? "Confirmando reservas…"
                  : `Confirmar ${items.length} ${
                      items.length === 1 ? "turno" : "turnos"
                    }`}
              </button>

              <Link
                to="/profesionales"
                className="button secondary"
              >
                Seguir buscando profesionales
              </Link>
            </div>
          </div>

        </>
      )}
    </div>
  );
}
