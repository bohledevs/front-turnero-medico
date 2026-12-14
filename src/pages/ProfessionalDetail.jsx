import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import { useAuth } from "../context/auth";
import {
  addDays,
  formatDate,
  formatTime,
  fullName,
  initials,
  isValidDate,
  today,
  horariosSuperpuestos,
} from "../lib/domain";
import {
  Alert,
  EmptyState,
  Loading,
  ResourceError,
} from "../components/Feedback";
import Field from "../components/Field";
import Modal from "../components/Modal";
import DoctorAvatar from "../components/DoctorAvatar";
import {
  obtenerDoctorPorId,
  selectDoctorSeleccionado,
  selectDoctorSeleccionadoError,
  selectDoctorSeleccionadoLoading,
} from "../store/slices/doctoresSlice";
import {
  consultarDisponibilidad,
  limpiarErrorReserva,
  reservarTurno,
  selectDisponibilidad,
  selectDisponibilidadError,
  selectDisponibilidadLoading,
  selectReservaError,
  selectReservaLoading,
} from "../store/slices/turnosSlice";
import {
  agregarItemCarrito,
  cargarCarrito,
  selectCarrito,
  selectEstadoCarrito,
  selectMutacionCarrito,
  turnoEstaEnCarrito,
} from "../store/slices/carritoSlice";
export default function ProfessionalDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requestedDate = params.get("fecha");
  const date =
    isValidDate(requestedDate) && requestedDate >= today()
      ? requestedDate
      : today();
  const [selected, setSelected] = useState(null);
  // Perfil, horarios y reserva vienen del store (doctoresSlice y turnosSlice).
  const doctorCargado = useSelector(selectDoctorSeleccionado);
  const doctorLoading = useSelector(selectDoctorSeleccionadoLoading);
  const doctorError = useSelector(selectDoctorSeleccionadoError);
  const slots = useSelector(selectDisponibilidad);
  const slotsLoading = useSelector(selectDisponibilidadLoading);
  const slotsError = useSelector(selectDisponibilidadError);
  const reserving = useSelector(selectReservaLoading);
  const reserveError = useSelector(selectReservaError);
  const carrito = useSelector(selectCarrito);
  const carritoStatus = useSelector(selectEstadoCarrito);
  const addingToCart = useSelector(selectMutacionCarrito) === "loading";
  // El error del carrito es de esta pantalla: no tiene que aparecer después en "Mi carrito".
  const [cartError, setCartError] = useState(null);
  const busy = reserving || addingToCart;
  const error = reserveError || cartError;
  // El store puede tener todavía el perfil que se vio antes: solo vale si es este id.
  const doctor =
    String(doctorCargado?.id) === String(id) ? doctorCargado : null;

  useEffect(() => {
    const pedido = dispatch(obtenerDoctorPorId(id));
    return () => pedido.abort();
  }, [dispatch, id]);

  // Cambiar de fecha cancela el pedido de horarios anterior.
  useEffect(() => {
    const pedido = dispatch(
      consultarDisponibilidad({ doctorId: id, fecha: date }),
    );
    return () => pedido.abort();
  }, [dispatch, id, date]);

  // Un error de reserva no tiene que seguir visible en otro perfil.
  useEffect(() => {
    dispatch(limpiarErrorReserva());
  }, [dispatch, id]);

  const reloadDoctor = () => dispatch(obtenerDoctorPorId(id));
  const reloadSlots = () =>
    dispatch(consultarDisponibilidad({ doctorId: id, fecha: date }));
  const clearError = () => {
    dispatch(limpiarErrorReserva());
    setCartError(null);
  };
  const enCarrito = turnoEstaEnCarrito(carrito, id, selected?.fechaHoraInicio);
  // Detectar conflictos con otros turnos del carrito.
const superpuestoEnCarrito = Boolean(
  selected &&
    carrito?.items?.some((item) =>
      horariosSuperpuestos(item, selected),
    ),
);

  if (doctorLoading || (!doctor && !doctorError))
    return (
      <div className="container page">
        <Loading />
      </div>
    );
  if (doctorError && doctorError.status !== 404)
    return (
      <div className="container page">
        <ResourceError error={doctorError} retry={reloadDoctor} />
      </div>
    );
  if (!doctor)
    return (
      <div className="container page">
        <EmptyState
          title="Profesional no encontrado"
          action={
            <Link className="button" to="/profesionales">
              Volver a profesionales
            </Link>
          }
        >
          No pudimos encontrar este perfil.
        </EmptyState>
      </div>
    );
  async function reserve() {
  if (
    !selected ||
    busy ||
    superpuestoEnCarrito ||
    carritoStatus !== "succeeded"
  ) {
    return;
  }

  try {
      const appointment = await dispatch(
        reservarTurno({
          doctor: { id: doctor.id },
          fechaHoraInicio: selected.fechaHoraInicio,
        }),
      ).unwrap();
      navigate("/mis-turnos", {
        state: { booked: appointment.id },
        replace: true,
      });
    } catch (failure) {
      // El mensaje queda en reservaError. Si el horario ya no sirve, se vuelven a pedir.
      if (failure.status === 409 || failure.status === 400) {
        setSelected(null);
        reloadSlots();
      }
    }
  }
  // Guarda el horario en el carrito sin reservarlo (POST /api/carrito/items).
async function agregarAlCarrito() {
  if (
    !selected ||
    enCarrito ||
    superpuestoEnCarrito ||
    busy ||
    carritoStatus !== "succeeded"
  ) {
    return;
  }

  clearError();
    try {
      await dispatch(
        agregarItemCarrito({
          doctor: { id: doctor.id },
          fechaHoraInicio: selected.fechaHoraInicio,
        }),
      ).unwrap();
      setSelected(null);
      navigate("/carrito");
    } catch (failure) {
      setCartError(failure);
      // El horario pudo ocuparse o ya estar en el carrito: se actualizan ambos.
      if (failure.status === 409) {
        dispatch(cargarCarrito());
        reloadSlots();
      }
    }
  }
  return (
    <div className="container page">
      <Link className="back-link" to="/profesionales">
        <ArrowLeft size={17} /> Todos los profesionales
      </Link>
      <div className="profile-layout">
        <aside className="profile-card">
          <DoctorAvatar doctor={doctor} large />
          <span className="eyebrow">{doctor.especialidadNombre}</span>
          <h1>{fullName(doctor)}</h1>
          <p className="with-icon">
            <BadgeCheck size={17} />
            Matrícula {doctor.matriculaNacional}
          </p>

          <div className="profile-biography">
            <h3>Sobre el profesional</h3>
            <p>
              {doctor.descripcion?.trim() ||
                "Este profesional todavía no tiene una descripción disponible."}
            </p>
          </div>

          <div className="profile-divider" />

          <h3>Tu próxima consulta</h3>
          <p>
            Elegí una fecha para ver los horarios disponibles de este
            profesional.
          </p>
          <div className="profile-detail">
            <CalendarDays size={18} />
            <span>Horarios actualizados al consultar</span>
          </div>
          <div className="profile-detail">
            <ShieldCheck size={18} />
            <span>Reserva con confirmación</span>
          </div>
        </aside>
        <section className="availability-panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">DISPONIBILIDAD</span>
              <h2>Encontrá tu momento.</h2>
              <p className="muted">
                Todos los horarios corresponden a Buenos Aires.
              </p>
            </div>
          </div>
          <Field
            label="Fecha de la consulta"
            type="date"
            value={date}
            min={today()}
            onChange={(event) => {
              if (event.target.value) {
                setParams({ fecha: event.target.value });
                setSelected(null);
                clearError();
              }
            }}
          />
          <div className="date-strip">
            {Array.from({ length: 7 }, (_, i) => addDays(today(), i)).map(
              (value) => (
                <button
                  key={value}
                  className={"date-chip " + (date === value ? "selected" : "")}
                  onClick={() => {
                    setParams({ fecha: value });
                    setSelected(null);
                    clearError();
                  }}
                  aria-pressed={date === value}
                >
                  <span>
                    {formatDate(value, {
                      weekday: "short",
                      day: undefined,
                      month: undefined,
                    })}
                  </span>
                  <strong>{value.slice(8)}</strong>
                  <small>
                    {formatDate(value, { month: "short", day: undefined })}
                  </small>
                </button>
              ),
            )}
          </div>
          <div className="results-heading">
            <h3>{formatDate(date, { weekday: "long" })}</h3>
            <span>
              <Clock size={14} /> Horarios de atención
            </span>
          </div>
          <Alert>{error?.message}</Alert>
          {slotsLoading ? (
            <Loading label="Consultando horarios…" />
          ) : slotsError ? (
            <ResourceError error={slotsError} retry={reloadSlots} />
          ) : !slots.length ? (
            <EmptyState title="Sin horarios para esta fecha">
              Probá con otro día para encontrar tu próximo turno.
            </EmptyState>
          ) : (
            <>
              <div className="slots">
                {slots.map((slot) => (
                  <button
                    key={slot.fechaHoraInicio}
                    className={
                      "slot " +
                      (selected?.fechaHoraInicio === slot.fechaHoraInicio
                        ? "selected"
                        : "")
                    }
                    aria-pressed={
                      selected?.fechaHoraInicio === slot.fechaHoraInicio
                    }
                    onClick={() => {
                      setSelected(slot);
                      clearError();
                    }}
                  >
                    <Clock size={15} />
                    {formatTime(slot.fechaHoraInicio)}
                    {selected?.fechaHoraInicio === slot.fechaHoraInicio && (
                      <Check size={15} />
                    )}
                  </button>
                ))}
              </div>
              <p className="availability-note">
                El horario se confirma al completar la reserva.
              </p>
            </>
          )}
          {!user && (
            <div className="inline-callout">
              <div>
                <strong>Tu turno, a un paso.</strong>
                <p>Ingresá con tu cuenta de paciente para reservar.</p>
              </div>
              <Link
                to="/ingresar"
                state={{ from: location.pathname + location.search }}
                className="button"
              >
                Ingresar <ArrowRight size={16} />
              </Link>
            </div>
          )}
          {user && user.rol !== "PACIENTE" && (
            <div className="help-note">
              Estás consultando disponibilidad con una cuenta de{" "}
              {user.rol === "ADMIN" ? "administración" : "profesional"}. Las
              reservas regulares se realizan desde la cuenta del paciente.
            </div>
          )}
        </section>
      </div>
      {selected && user?.rol === "PACIENTE" && (
        <Modal
          title="Guardar o reservar turno"
          busy={busy}
          onClose={() => setSelected(null)}
        >
          <div className="booking-summary">
            <span className="avatar">{initials(doctor)}</span>
            <div>
              <h3>{fullName(doctor)}</h3>
              <p>{doctor.especialidadNombre}</p>
            </div>
          </div>
          <div className="booking-details">
            <p>
              <CalendarDays size={18} />
              {formatDate(selected.fechaHoraInicio, {
                weekday: "long",
                year: "numeric",
              })}
            </p>
            <p>
              <Clock size={18} />
              {formatTime(selected.fechaHoraInicio)} a{" "}
              {formatTime(selected.fechaHoraFin)} · Buenos Aires
            </p>
          </div>
          <p className="muted">
            Si confirmás la reserva, quedará a nombre de {fullName(user)}.
          </p>
          <Alert>{error?.message}</Alert>
          {enCarrito && (
            <Alert>
              Este horario ya está en tu carrito. Podés verlo desde Mi carrito.
            </Alert>
          )}
          {superpuestoEnCarrito && !enCarrito && (
  <Alert>
    El horario seleccionado se superpone con otro turno
    de tu carrito. Elegí otro horario o eliminá el turno
    que genera el conflicto.
  </Alert>
)}
          {carritoStatus === "failed" && (
            <Alert>
              No pudimos consultar tu carrito. Entrá a Mi carrito para volver a
              intentarlo.
            </Alert>
          )}
          <div className="modal-actions">
            <button
              className="button secondary"
              onClick={() => setSelected(null)}
              disabled={busy}
            >
              Volver
            </button>

<button
  type="button"
  className="button secondary"
  onClick={agregarAlCarrito}
  disabled={
    busy ||
    enCarrito ||
    superpuestoEnCarrito ||
    carritoStatus !== "succeeded"
  }
>
  <ShoppingCart size={17} />

  {addingToCart
    ? "Agregando…"
    : enCarrito
      ? "Ya está en el carrito"
      : superpuestoEnCarrito
        ? "Horario superpuesto"
        : "Agregar al carrito"}
</button>

           <button
  type="button"
  className="button"
  onClick={reserve}
  disabled={
    busy ||
    superpuestoEnCarrito ||
    carritoStatus !== "succeeded"
  }
>
  {reserving ? "Reservando…" : "Confirmar reserva"}
  <Check size={17} />
</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
