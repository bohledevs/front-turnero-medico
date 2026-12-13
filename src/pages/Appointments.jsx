import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import { useAuth } from "../context/auth";
import {
  STATUS,
  addDays,
  allowedTransitions,
  formatDate,
  formatTime,
  fullName,
  today,
  nowLocal,
} from "../lib/domain";
import PageHeading from "../components/PageHeading";
import Field from "../components/Field";
import {
  Alert,
  EmptyState,
  Loading,
  ResourceError,
} from "../components/Feedback";
import AppointmentActions from "../components/AppointmentActions";
import ExtraAppointment from "../components/ExtraAppointment";
import {
  cambiarEstado,
  cambiarFecha,
  cambiarPagina,
  cambiarPeriodo,
  cambiarProfesional,
  limpiarFiltros,
  selectFiltrosTurnos,
} from "../store/slices/filtrosTurnosSlice";
import {
  listarDoctores,
  selectDoctores,
  selectDoctoresError,
} from "../store/slices/doctoresSlice";
import {
  listarTurnos,
  selectTurnos,
  selectTurnosError,
  selectTurnosLoading,
} from "../store/slices/turnosSlice";
const actionLabels = {
  CONFIRMADO: "Confirmar",
  ATENDIDO: "Marcar atendido",
  AUSENTE: "Marcar ausente",
  CANCELADO_PACIENTE: "Cancelar",
  CANCELADO_MEDICO: "Cancelar como profesional",
};
export default function Appointments({ staff = false }) {
  const { user } = useAuth();
  const location = useLocation();
  // Los filtros viven en el store: se conservan al ir a otra pantalla y volver.
  const dispatch = useDispatch();
  const filtros = useSelector(selectFiltrosTurnos);
  const { periodo: period, estado: status, doctorId, pagina: page } = filtros;
  const date = filtros.fecha ?? (staff ? today() : "");
  const [action, setAction] = useState(null);
  const [extra, setExtra] = useState(false);

  const [message, setMessage] = useState(() => {
    const cantidad = location.state?.bookedCount;

    if (cantidad) {
      return cantidad === 1
        ? "Tu turno se reservó correctamente."
        : `Tus ${cantidad} turnos se reservaron correctamente.`;
  }

    return location.state?.booked
      ? "Tu turno se reservó correctamente. Podés verlo a continuación."
      : "";
});

  // Médicos y turnos vienen del store; los thunks hacen los pedidos a la API.
  const doctors = useSelector(selectDoctores);
  const doctorsError = useSelector(selectDoctoresError);
  const data = useSelector(selectTurnos);
  const turnosLoading = useSelector(selectTurnosLoading);
  const turnosError = useSelector(selectTurnosError);
  const filtrosApi = useMemo(
    () => ({
      page,
      size: 8,
      estado: status,
      doctorId,
      fechaDesde: date
        ? date + "T00:00:00"
        : !staff && period === "upcoming"
          ? nowLocal()
          : undefined,
      fechaHasta: date ? date + "T23:59:59" : undefined,
      sort:
        !staff && period === "all"
          ? "fechaHoraInicio,desc"
          : "fechaHoraInicio,asc",
    }),
    [page, status, doctorId, date, staff, period],
  );
  // Los médicos solo hacen falta para los selects del administrador (filtro y sobreturno):
  // los nombres de cada turno ya vienen en la respuesta de /api/turnos.
  const needsDoctors = user.rol === "ADMIN";
  useEffect(() => {
    if (!needsDoctors) return;
    const pedido = dispatch(listarDoctores());
    return () => pedido.abort();
  }, [dispatch, needsDoctors]);
  // Al cambiar un filtro se cancela el pedido anterior: no puede pisar al nuevo.
  useEffect(() => {
    const pedido = dispatch(listarTurnos(filtrosApi));
    return () => pedido.abort();
  }, [dispatch, filtrosApi]);
  function saved(text) {
    setAction(null);
    setExtra(false);
    setMessage(text);
    dispatch(listarTurnos(filtrosApi));
  }
  return (
    <div className="container page">
      <PageHeading
        eyebrow={staff ? "ESPACIO PROFESIONAL" : "TU ATENCIÓN, ORGANIZADA"}
        title={
          staff
            ? user.rol === "ADMIN"
              ? "Agenda del consultorio"
              : "Mi agenda"
            : "Mis turnos"
        }
        description={
          staff
            ? "Consultá las consultas y acompañá cada paso de la atención."
            : "Tus próximas consultas y el historial de tu atención, en un solo lugar."
        }
        action={
          staff ? (
            <button className="button" onClick={() => setExtra(true)}>
              <Plus size={17} />
              Agregar sobreturno
            </button>
          ) : (
            <Link className="button" to="/profesionales">
              <Plus size={17} />
              Reservar un turno
            </Link>
          )
        }
      />
      {!staff && (
        <p className="patient-number">
          Paciente Nº {user.id} · {fullName(user)}
        </p>
      )}
      <Alert success>{message}</Alert>
      {!staff && (
        <div className="tabs" role="group" aria-label="Período">
          <button
            className={period === "upcoming" ? "active" : ""}
            onClick={() => dispatch(cambiarPeriodo("upcoming"))}
          >
            Próximos turnos
          </button>
          <button
            className={period === "all" ? "active" : ""}
            onClick={() => dispatch(cambiarPeriodo("all"))}
          >
            Todos / historial
          </button>
        </div>
      )}
      <div className="appointments-filters">
        {staff && (
          <div className="day-nav">
            <button
              className="icon-button"
              aria-label="Día anterior"
              onClick={() =>
                dispatch(cambiarFecha(addDays(date || today(), -1)))
              }
            >
              <ChevronLeft size={20} />
            </button>
            <button
              className="button secondary small"
              onClick={() => dispatch(cambiarFecha(today()))}
            >
              Hoy
            </button>
            <button
              className="icon-button"
              aria-label="Día siguiente"
              onClick={() =>
                dispatch(cambiarFecha(addDays(date || today(), 1)))
              }
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
        <Field
          label="Fecha"
          type="date"
          value={date}
          onChange={(event) => dispatch(cambiarFecha(event.target.value))}
        />
        <Field
          as="select"
          label="Estado"
          value={status}
          onChange={(event) => dispatch(cambiarEstado(event.target.value))}
        >
          <option value="">Todos los estados</option>
          {Object.entries(STATUS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Field>
        {user.rol === "ADMIN" && (
          <Field
            as="select"
            label="Profesional"
            value={doctorId}
            onChange={(event) =>
              dispatch(cambiarProfesional(event.target.value))
            }
          >
            <option value="">Todos los profesionales</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {fullName(doctor)}
              </option>
            ))}
          </Field>
        )}
        {(date || status || doctorId) && (
          <button
            className="text-button"
            onClick={() => dispatch(limpiarFiltros())}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      {needsDoctors && doctorsError && (
        <ResourceError
          error={doctorsError}
          retry={() => dispatch(listarDoctores())}
        />
      )}
      <section className="appointments-panel">
        <div className="results-heading">
          <h2>
            <CalendarDays size={20} />
            {date
              ? formatDate(date, { weekday: "long" })
              : period === "all"
                ? "Historial de turnos"
                : "Tus consultas"}
          </h2>
          {!turnosLoading && data && (
            <span>
              {data.totalElements} turno{data.totalElements !== 1 ? "s" : ""}
            </span>
          )}
        </div>
        {turnosLoading ? (
          <Loading />
        ) : turnosError ? (
          <ResourceError
            error={turnosError}
            retry={() => dispatch(listarTurnos(filtrosApi))}
          />
        ) : !data?.content?.length ? (
          <EmptyState
            title="No hay turnos para mostrar"
            action={
              !staff ? (
                <Link className="button secondary" to="/profesionales">
                  Encontrar un profesional <ArrowRight size={16} />
                </Link>
              ) : null
            }
          >
            Probá otra fecha o modificá los filtros.
          </EmptyState>
        ) : (
          <div className="appointment-list">
            {data.content.map((turn) => {
              // Los nombres vienen en el turno (TurnoResponse): no hace falta cruzarlo con los médicos.
              const doctorName =
                turn.doctorNombre || "Profesional Nº " + turn.doctor.id;
              const specialty = turn.especialidad || "Consulta médica";
              const patientName = turn.paciente
                ? turn.pacienteNombre || "Paciente Nº " + turn.paciente.id
                : "Sin paciente";
              const transitions = allowedTransitions(turn.estado, user.rol);
              return (
                <article className="appointment-row" key={turn.id}>
                  <div className="appointment-date">
                    <strong>{formatTime(turn.fechaHoraInicio)}</strong>
                    <span>
                      {formatDate(turn.fechaHoraInicio, { month: "short" })}
                    </span>
                  </div>
                  <div className="appointment-person">
                    {/* En la agenda importa quién viene; en Mis turnos, con quién. */}
                    <h3>{staff ? patientName : doctorName}</h3>
                    <p>{staff ? doctorName + " · " + specialty : specialty}</p>
                    <small>
                      Hasta {formatTime(turn.fechaHoraFin)} · Turno Nº {turn.id}
                      {/* El número de paciente se usa para cargar sobreturnos. */}
                      {staff && turn.paciente
                        ? " · Paciente Nº " + turn.paciente.id
                        : ""}
                      {turn.esSobreturned ? " · Sobreturno" : ""}
                    </small>
                  </div>
                  <div className="appointment-state">
                    <span
                      className={"status status-" + turn.estado.toLowerCase()}
                    >
                      {turn.estado === "ATENDIDO" && <Check size={13} />}{" "}
                      {STATUS[turn.estado] || turn.estado}
                    </span>
                    {turn.esSobreturned && turn.justificacionSobreturned && (
                      <p className="extra-reason">
                        {turn.justificacionSobreturned}
                      </p>
                    )}
                  </div>
                  <div className="appointment-actions">
                    {transitions.map((target) => (
                      <button
                        key={target}
                        className={
                          "text-button " +
                          (target.startsWith("CANCELADO") ? "danger-text" : "")
                        }
                        onClick={() => setAction({ appointment: turn, target })}
                      >
                        {user.rol === "ADMIN" && target === "CANCELADO_PACIENTE"
                          ? "Cancelar como paciente"
                          : actionLabels[target]}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {data && data.totalPages > 1 && (
          <div className="pagination">
            <button
              className="button secondary small"
              disabled={page === 0 || turnosLoading}
              onClick={() => dispatch(cambiarPagina(page - 1))}
            >
              <ArrowLeft size={16} />
              Anterior
            </button>
            <span>
              Página {page + 1} de {data.totalPages}
            </span>
            <button
              className="button secondary small"
              disabled={page + 1 >= data.totalPages || turnosLoading}
              onClick={() => dispatch(cambiarPagina(page + 1))}
            >
              Siguiente
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </section>
      {action && (
        <AppointmentActions
          {...action}
          onClose={() => setAction(null)}
          onSaved={() => saved("El turno se actualizó correctamente.")}
        />
      )}
      {extra && (
        <ExtraAppointment
          user={user}
          doctors={doctors}
          onClose={() => setExtra(false)}
          onSaved={() =>
            saved(
              "El sobreturno se creó correctamente. Seleccioná su fecha para verlo.",
            )
          }
        />
      )}
    </div>
  );
}
