import {
  horariosSuperpuestos,
  isValidDate,
  isFuture,
} from "../lib/domain.js";
const DATA_FILES = {
  specialties: "/data/especialidades.json",
  doctors: "/data/doctores.json",
  availability: "/data/disponibilidad.json",
  appointments: "/data/turnos.json",
  patients: "/data/pacientes.json",
  accounts: "/data/cuentas-demo.json",
};

let statePromise;

// Descarta los cambios hechos en la demo y vuelve a leer los JSON originales.
export function resetStaticState() {
  statePromise = null;
}

export class StaticApiError extends Error {
  constructor(message, status = 0, fieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function fail(message, status, fieldErrors) {
  throw new StaticApiError(message, status, fieldErrors);
}

function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new StaticApiError(
      `No se pudo cargar el fixture ${path}.`,
      response.status,
    );
  }
  return response.json();
}

function shiftDate(value, days) {
  const [date, time] = value.split("T");
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return `${shifted.toISOString().slice(0, 10)}T${time}`;
}

function dayOfWeek(value) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function argentinaDateTime() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

function dayOffsetFromFixture() {
  const [year, month, day] = argentinaDateTime().slice(0, 10).split("-");
  const current = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const fixture = Date.UTC(2026, 9, 19);
  return Math.round((current - fixture) / 86400000);
}

async function loadState() {
  if (!statePromise) {
    statePromise = Promise.all(
      Object.entries(DATA_FILES).map(async ([key, path]) => [
        key,
        await readJson(path),
      ]),
    )
      .then((entries) => {
        const data = Object.fromEntries(entries);
        const offset = dayOffsetFromFixture();
        data.appointments.content = data.appointments.content.map(
          (appointment) => ({
            ...appointment,
            fechaHoraInicio: shiftDate(appointment.fechaHoraInicio, offset),
            fechaHoraFin: shiftDate(appointment.fechaHoraFin, offset),
          }),
        );
        data.schedules = {};

        // Carritos temporales del modo de demostración.
        data.carritos = [];

        data.nextIds = {
          doctor: Math.max(...data.doctors.map(({ id }) => id)) + 1,
          specialty: Math.max(...data.specialties.map(({ id }) => id)) + 1,
          appointment:
            Math.max(...data.appointments.content.map(({ id }) => id)) + 1,
          patient: Math.max(...data.patients.map(({ id }) => id)) + 1,
          schedule: 1,
          carrito: 1,
          itemCarrito: 1,
        };
        return data;
      })
      .catch((error) => {
        statePromise = null;
        throw error;
      });
  }
  const data = await statePromise;
  return data;
}

function profile(data, session) {
  if (!session?.token) fail("Debés ingresar para continuar.", 401);
  const account = data.accounts.find(
    ({ response }) => response.token === session.token,
  );
  if (!account) fail("La sesión está vencida o no es válida.", 401);
  return account.response;
}

function requireRole(user, ...roles) {
  if (!roles.includes(user.rol))
    fail("No tenés permiso para esta operación.", 403);
}

// Igual que TurnoResponse del back: además de los ids trae los nombres del médico,
// su especialidad y el paciente, así las pantallas no piden esos recursos aparte.
function turnoResponse(data, turno) {
  const doctor = data.doctors.find(({ id }) => id === turno.doctor?.id);
  const paciente = turno.paciente
    ? data.patients.find(({ id }) => id === turno.paciente.id)
    : null;
  const nombre = (persona) =>
    [persona?.nombre, persona?.apellido].filter(Boolean).join(" ") || null;
  return {
    id: turno.id,
    doctor: turno.doctor,
    paciente: turno.paciente ?? null,
    doctorNombre: nombre(doctor),
    especialidad: doctor?.especialidadNombre ?? null,
    pacienteNombre: nombre(paciente),
    fechaHoraInicio: turno.fechaHoraInicio,
    fechaHoraFin: turno.fechaHoraFin,
    estado: turno.estado,
    esSobreturned: turno.esSobreturned,
    justificacionSobreturned: turno.justificacionSobreturned,
  };
}

function pageResponse(content, page, size, sortKey) {
  const totalElements = content.length;
  const totalPages = Math.ceil(totalElements / size);
  const sort = {
    empty: !sortKey,
    sorted: Boolean(sortKey),
    unsorted: !sortKey,
  };
  const pageContent = content.slice(page * size, (page + 1) * size);
  return {
    content: pageContent,
    pageable: {
      pageNumber: page,
      pageSize: size,
      sort,
      offset: page * size,
      paged: true,
      unpaged: false,
    },
    last: page + 1 >= totalPages,
    totalPages,
    totalElements,
    size,
    number: page,
    sort,
    first: page === 0,
    numberOfElements: pageContent.length,
    empty: pageContent.length === 0,
  };
}


// Obtener los horarios disponibles de un profesional.
function horariosDisponiblesDemo(data, doctorId, fecha) {
  const ocupados = data.appointments.content.filter(
    (turno) =>
      turno.doctor.id === doctorId &&
      !["CANCELADO_PACIENTE", "CANCELADO_MEDICO"].includes(
        turno.estado,
      ),
  );

  return data.availability
    .filter(
      (slot) =>
        slot.doctor.id === doctorId &&
        dayOfWeek(slot.fechaHoraInicio) === dayOfWeek(fecha),
    )
    .map((slot) => ({
      ...slot,
      fechaHoraInicio: `${fecha}${slot.fechaHoraInicio.slice(10)}`,
      fechaHoraFin: `${fecha}${slot.fechaHoraFin.slice(10)}`,
    }))
    .filter(
      (slot) =>
        isFuture(slot.fechaHoraInicio) &&
        !ocupados.some((turno) =>
          horariosSuperpuestos(turno, slot),
        ),
    );
}

// Validar que el paciente no tenga reservas superpuestas.
function validarDisponibilidadPacienteDemo(
  data,
  pacienteId,
  horario,
) {
  const conflicto = data.appointments.content.some(
    (turno) =>
      turno.paciente?.id === pacienteId &&
      ["RESERVADO", "CONFIRMADO"].includes(turno.estado) &&
      horariosSuperpuestos(turno, horario),
  );

  if (conflicto) {
    fail(
      "Ya existe otro turno del paciente que se superpone con el horario seleccionado.",
      409,
    );
  }
}

// Validar la disponibilidad antes de realizar una reserva.
function validarReservaDemo(
  data,
  pacienteId,
  doctorId,
  fechaHoraInicio,
) {
  if (
    !Number.isInteger(doctorId) ||
    doctorId <= 0 ||
    typeof fechaHoraInicio !== "string" ||
    !isValidDate(fechaHoraInicio.slice(0, 10)) ||
    !fechaHoraInicio.includes("T")
  ) {
    fail("Indicá un profesional y horario válidos.", 400);
  }

  const doctor = data.doctors.find(
    (item) => item.id === doctorId,
  );

  if (!doctor) {
    fail("No encontramos al profesional indicado.", 404);
  }

  if (!isFuture(fechaHoraInicio)) {
    fail("La fecha y hora del turno deben ser futuras.", 400);
  }

  const disponibles = horariosDisponiblesDemo(
    data,
    doctorId,
    fechaHoraInicio.slice(0, 10),
  );

  const horario = disponibles.find(
    (slot) => slot.fechaHoraInicio === fechaHoraInicio,
  );

  if (!horario) {
    fail("El horario ya no está disponible.", 409);
  }

  validarDisponibilidadPacienteDemo(
    data,
    pacienteId,
    horario,
  );

  return horario;
}

// Construir una reserva sin modificar todavía los datos.
function construirReservaDemo(
  pacienteId,
  doctorId,
  horario,
) {
  return {
    doctor: { id: doctorId },
    paciente: { id: pacienteId },
    fechaHoraInicio: horario.fechaHoraInicio,
    fechaHoraFin: horario.fechaHoraFin,
    estado: "RESERVADO",
    esSobreturned: false,
    justificacionSobreturned: null,
  };
}


function matchesAppointment(appointment, params) {
  const start = appointment.fechaHoraInicio;
  return (
    (!params.get("doctorId") ||
      appointment.doctor.id === Number(params.get("doctorId"))) &&
    (!params.get("pacienteId") ||
      appointment.paciente?.id === Number(params.get("pacienteId"))) &&
    (!params.get("estado") || appointment.estado === params.get("estado")) &&
    (!params.get("fechaDesde") || start >= params.get("fechaDesde")) &&
    (!params.get("fechaHasta") || start <= params.get("fechaHasta"))
  );
}

function validatePatient(values) {
  const fieldErrors = {};
  if (!/^\d{7,8}$/.test(values.dni || "")) {
    fieldErrors.dni = "El DNI debe tener 7 u 8 dígitos numéricos.";
  }
  for (const field of ["nombre", "apellido", "email", "password"]) {
    if (!values[field]?.trim())
      fieldErrors[field] = "Este campo es obligatorio.";
  }
  if (values.password?.length < 8) {
    fieldErrors.password = "La contraseña debe tener al menos 8 caracteres.";
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    fieldErrors.email = "El email debe tener un formato válido.";
  }
  if (
    !values.fechaNacimiento ||
    values.fechaNacimiento >= argentinaDateTime().slice(0, 10)
  ) {
    fieldErrors.fechaNacimiento =
      "La fecha de nacimiento debe ser anterior a hoy.";
  }
  if (values.telefono && !/^\d{6,20}$/.test(values.telefono)) {
    fieldErrors.telefono = "El teléfono debe tener entre 6 y 20 dígitos.";
  }
  if (Object.keys(fieldErrors).length) {
    fail("Revisá los datos ingresados.", 400, fieldErrors);
  }
}

// Devuelve copias: Redux congela lo que guarda en el store, y si recibiera los arreglos internos
// de la demo, el próximo alta fallaría con "object is not extensible".
export async function staticRequest(path, options) {
  const respuesta = await resolveStaticRequest(path, options);
  return respuesta === undefined ? undefined : structuredClone(respuesta);
}

async function resolveStaticRequest(
  path,
  { method = "GET", body, signal, session } = {},
) {
  checkAbort(signal);
  const data = await loadState();
  checkAbort(signal);
  const params = new URLSearchParams(path.split("?")[1] || "");
  const route = path.split("?")[0];

  if (route === "/auth/login" && method === "POST") {
    const account = data.accounts.find(
      ({ email, password }) =>
        email.toLowerCase() === (body.email || "").trim().toLowerCase() &&
        password === body.password,
    );
    if (!account) fail("Email o contraseña incorrectos.", 401);
    return { ...account.response };
  }
  // Equivalentes de GET /api/auth/me y POST /api/auth/logout del backend.
  if (route === "/auth/me" && method === "GET") {
    // eslint-disable-next-line no-unused-vars
    const { token, tokenType, ...usuario } = profile(data, session);
    const restantes = Math.round((session.expiresAt - Date.now()) / 1000);
    return { ...usuario, expiresIn: Math.max(0, restantes) };
  }
  if (route === "/auth/logout" && method === "POST") {
    return null;
  }
  if (route === "/auth/register" && method === "POST") {
    validatePatient(body);
    if (
      data.patients.some(
        ({ dni, email }) =>
          dni === body.dni ||
          email.toLowerCase() === body.email.trim().toLowerCase(),
      )
    ) {
      fail("El DNI o email ya se encuentra registrado.", 409);
    }
    const patient = {
      id: data.nextIds.patient++,
      dni: body.dni,
      nombre: body.nombre,
      apellido: body.apellido,
      email: body.email.trim(),
      telefono: body.telefono ?? null,
      rol: "PACIENTE",
      activo: true,
      fechaNacimiento: body.fechaNacimiento,
      obraSocial: body.obraSocial ?? null,
      numeroAfiliado: body.numeroAfiliado ?? null,
    };
    const response = {
      id: patient.id,
      nombre: patient.nombre,
      apellido: patient.apellido,
      email: patient.email,
      rol: patient.rol,
      token: `static-paciente-${patient.id}`,
      tokenType: "Bearer",
      expiresIn: 3600,
    };
    data.patients.push(patient);
    data.accounts.push({
      email: body.email.trim(),
      password: body.password,
      response,
    });
    return patient;
  }

  // ===== CARRITO DE TURNOS: MODO ESTÁTICO =====

  // GET /api/carrito
  if (route === "/carrito" && method === "GET") {
    const user = profile(data, session);
    requireRole(user, "PACIENTE");

    return data.carritos
      .filter((cart) => cart.paciente.id === user.id)
      .map((cart) => ({
        ...cart,
        items: [...cart.items],
      }));
  }


  // POST /api/carrito/items
  if (route === "/carrito/items" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "PACIENTE");

    const doctorId = Number(body?.doctor?.id);
    const fechaHoraInicio = body?.fechaHoraInicio;

    const horario = validarReservaDemo(
      data,
      user.id,
      doctorId,
      fechaHoraInicio,
    );

    let carrito = data.carritos.find(
      (item) => item.paciente.id === user.id,
    );

    // No admitir el mismo turno dos veces.
    if (
      carrito?.items.some(
        (item) =>
          item.doctor.id === doctorId &&
          item.fechaHoraInicio === fechaHoraInicio,
      )
    ) {
      fail("Este horario ya está en tu carrito.", 409);
    }

    // No admitir turnos superpuestos.
    if (
      carrito?.items.some((item) =>
        horariosSuperpuestos(item, horario),
      )
    ) {
      fail(
        "El horario seleccionado se superpone con otro turno de tu carrito.",
        409,
      );
    }

    // Crear el carrito solamente si todavía no existe.
    if (!carrito) {
      carrito = {
        id: data.nextIds.carrito++,
        paciente: { id: user.id },
        items: [],
      };

      data.carritos.push(carrito);
    }

    carrito.items.push({
      id: data.nextIds.itemCarrito++,
      doctor: { id: doctorId },
      fechaHoraInicio,
      fechaHoraFin: horario.fechaHoraFin,
      fechaAgregado: argentinaDateTime(),
    });

    carrito.items.sort((a, b) =>
      a.fechaHoraInicio.localeCompare(b.fechaHoraInicio),
    );

    return {
      ...carrito,
      items: [...carrito.items],
    };
  }

  
  // POST /api/carrito/confirmar
  if (route === "/carrito/confirmar" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "PACIENTE");

    const carrito = data.carritos.find(
      (item) => item.paciente.id === user.id,
    );

    if (!carrito || carrito.items.length === 0) {
      fail("El carrito está vacío.", 400);
    }

    const reservas = [];

    // Validar todos los turnos antes de guardar cualquiera.
    for (const item of carrito.items) {
      const horario = validarReservaDemo(
        data,
        user.id,
        item.doctor.id,
        item.fechaHoraInicio,
      );

      // Verificar que no haya cambiado la duración.
      if (horario.fechaHoraFin !== item.fechaHoraFin) {
        fail(
          "La duración de uno de los turnos cambió. Volvé a seleccionarlo.",
          409,
        );
      }

      // Verificar conflictos entre los turnos a confirmar.
      if (
        reservas.some((reserva) =>
          horariosSuperpuestos(reserva, horario),
        )
      ) {
        fail(
          "Existen horarios superpuestos en tu carrito.",
          409,
        );
      }

      reservas.push(
        construirReservaDemo(
          user.id,
          item.doctor.id,
          horario,
        ),
      );
    }

    // Guardar solamente después de validar todos los turnos.
    const nuevasReservas = reservas.map((reserva) => ({
      ...reserva,
      id: data.nextIds.appointment++,
    }));

    data.appointments.content.push(...nuevasReservas);

    // Vaciar el carrito después de guardar las reservas.
    carrito.items = [];

    return {
      ...carrito,
      items: [],
    };
  }

  
  // DELETE /api/carrito/items/{itemId}
  const carritoItemMatch = route.match(/^\/carrito\/items\/(\d+)$/);

  if (carritoItemMatch && method === "DELETE") {
    const user = profile(data, session);
    requireRole(user, "PACIENTE");

    const itemId = Number(carritoItemMatch[1]);

    const carrito = data.carritos.find((cart) =>
      cart.items.some((item) => item.id === itemId),
    );

    if (!carrito) {
      fail("No encontramos ese turno en el carrito.", 404);
    }

    if (carrito.paciente.id !== user.id) {
      fail("No tenés permiso para modificar este carrito.", 403);
    }

    carrito.items = carrito.items.filter((item) => item.id !== itemId);

    return {
      ...carrito,
      items: [...carrito.items],
    };
  }

  if (method === "GET" && /^\/doctores\/\d+$/.test(route)) {
    const id = Number(route.split("/")[2]);

    const doctor = data.doctors.find((item) => item.id === id);

    if (!doctor) {
      fail(`Médico con id ${id} no encontrado`, 404);
    }

    return doctor;
  }

  if (route === "/doctores" && method === "GET") {
    return data.doctors.filter(
      (doctor) =>
        (!params.get("especialidadId") ||
          doctor.especialidadId === Number(params.get("especialidadId"))) &&
        (!params.get("nombre") ||
          `${doctor.nombre} ${doctor.apellido}`
            .toLowerCase()
            .includes(params.get("nombre").toLowerCase())),
    );
  }

  if (method === "GET" && /^\/especialidades\/\d+$/.test(route)) {
    const id = Number(route.split("/")[2]);

    const especialidad = data.specialties.find((item) => item.id === id);

    if (!especialidad) {
      fail(`Especialidad con id ${id} no encontrada`, 404);
    }

    return especialidad;
  }

  if (route === "/especialidades" && method === "GET") {
    return data.specialties;
  }

  if (method === "GET" && /^\/turnos\/\d+$/.test(route)) {
    const user = profile(data, session);

    requireRole(user, "PACIENTE", "MEDICO", "ADMIN");

    const id = Number(route.split("/")[2]);

    const turno = data.appointments.content.find((item) => item.id === id);

    if (!turno) {
      fail(`Turno con id ${id} no encontrado`, 404);
    }

    if (user.rol === "PACIENTE" && turno.paciente?.id !== user.id) {
      fail("No tiene permisos para esta operación", 403);
    }

    if (user.rol === "MEDICO" && turno.doctor?.id !== user.id) {
      fail("No tiene permisos para esta operación", 403);
    }

    return turnoResponse(data, turno);
  }

  if (route === "/turnos/disponibles" && method === "GET") {
    const doctorId = Number(params.get("doctorId"));
    const date = params.get("fecha");

    if (!doctorId || !isValidDate(date)) {
      fail("Indicá profesional y fecha.", 400);
    }

    return horariosDisponiblesDemo(
      data,
      doctorId,
      date,
    );
  }
  if (route === "/turnos" && method === "GET") {
    const user = profile(data, session);
    let appointments = data.appointments.content.filter((appointment) =>
      matchesAppointment(appointment, params),
    );
    if (user.rol === "PACIENTE") {
      appointments = appointments.filter(
        ({ paciente }) => paciente?.id === user.id,
      );
    } else if (user.rol === "MEDICO") {
      appointments = appointments.filter(({ doctor }) => doctor.id === user.id);
    }
    const sort = params.get("sort")?.split(",") || [];
    if (sort[0] === "fechaHoraInicio") {
      appointments.sort((a, b) =>
        sort[1] === "desc"
          ? b.fechaHoraInicio.localeCompare(a.fechaHoraInicio)
          : a.fechaHoraInicio.localeCompare(b.fechaHoraInicio),
      );
    }
    return pageResponse(
      appointments.map((turno) => turnoResponse(data, turno)),
      Math.max(0, Number(params.get("page") || 0)),
      Math.max(1, Number(params.get("size") || 10)),
      sort[0],
    );
  }

  if (route === "/turnos/reservar" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "PACIENTE");

    const doctorId = Number(body?.doctor?.id);
    const fechaHoraInicio = body?.fechaHoraInicio;

    const horario = validarReservaDemo(
      data,
      user.id,
      doctorId,
      fechaHoraInicio,
    );

    const response = {
      ...construirReservaDemo(
        user.id,
        doctorId,
        horario,
      ),
      id: data.nextIds.appointment++,
    };

    data.appointments.content.push(response);

    return turnoResponse(data, response);
  }

  const statusMatch = route.match(/^\/turnos\/(\d+)\/estado$/);
  if (statusMatch && method === "PATCH") {
    const user = profile(data, session);
    const appointment = data.appointments.content.find(
      ({ id }) => id === Number(statusMatch[1]),
    );
    if (!appointment) fail("No encontramos ese turno.", 404);
    if (
      (user.rol === "PACIENTE" && appointment.paciente?.id !== user.id) ||
      (user.rol === "MEDICO" && appointment.doctor.id !== user.id)
    ) {
      fail("No tenés permiso para modificar este turno.", 403);
    }
    const transitions = {
      RESERVADO: ["CONFIRMADO", "CANCELADO_PACIENTE", "CANCELADO_MEDICO"],
      CONFIRMADO: [
        "ATENDIDO",
        "AUSENTE",
        "CANCELADO_PACIENTE",
        "CANCELADO_MEDICO",
      ],
    };
    if (!transitions[appointment.estado]?.includes(body.estadoDestino)) {
      fail("No se permite esa transición de estado.", 409);
    }
    if (
      (user.rol === "PACIENTE" &&
        body.estadoDestino !== "CANCELADO_PACIENTE") ||
      (user.rol === "MEDICO" && body.estadoDestino === "CANCELADO_PACIENTE")
    ) {
      fail("No tenés permiso para esa transición de estado.", 403);
    }
    if (
      ["CANCELADO_PACIENTE", "CANCELADO_MEDICO"].includes(body.estadoDestino) &&
      !body.motivo?.trim()
    ) {
      fail("Ingresá un motivo para cancelar.", 400, {
        motivo: "El motivo es obligatorio.",
      });
    }
    appointment.estado = body.estadoDestino;
    return turnoResponse(data, appointment);
  }
  if (route === "/turnos/sobreturno" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "MEDICO", "ADMIN");
    const doctorId = user.rol === "MEDICO" ? user.id : body.doctor?.id;
    const patient = data.patients.find(({ id }) => id === body.paciente?.id);
    if (!data.doctors.some(({ id }) => id === doctorId) || !patient) {
      fail("No encontramos al profesional o paciente indicado.", 404);
    }
    if (!body.justificacionSobreturned?.trim()) {
      fail("La justificación es obligatoria.", 400, {
        justificacionSobreturned: "Ingresá una justificación.",
      });
    }
    if (
      body.fechaHoraInicio <= argentinaDateTime() ||
      body.fechaHoraFin <= argentinaDateTime() ||
      body.fechaHoraFin <= body.fechaHoraInicio
    ) {
      fail(
        "El horario del sobreturno debe ser futuro y tener una duración válida.",
        400,
      );
    }
    const conflicts = data.appointments.content.some(
      (appointment) =>
        appointment.doctor.id === doctorId &&
        appointment.fechaHoraInicio < body.fechaHoraFin &&
        appointment.fechaHoraFin > body.fechaHoraInicio &&
        !["CANCELADO_PACIENTE", "CANCELADO_MEDICO"].includes(
          appointment.estado,
        ),
    );
    if (conflicts) fail("El horario del profesional ya está ocupado.", 409);
        // Validar que el paciente no tenga otro turno superpuesto.
    validarDisponibilidadPacienteDemo(
      data,
      patient.id,
      {
        fechaHoraInicio: body.fechaHoraInicio,
        fechaHoraFin: body.fechaHoraFin,
      },
    );
    const response = {
      id: data.nextIds.appointment++,
      doctor: { id: doctorId },
      paciente: { id: patient.id },
      fechaHoraInicio: body.fechaHoraInicio,
      fechaHoraFin: body.fechaHoraFin,
      estado: "RESERVADO",
      esSobreturned: true,
      justificacionSobreturned: body.justificacionSobreturned,
    };
    data.appointments.content.push(response);
    return turnoResponse(data, response);
  }
  if (route === "/admin/especialidades" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "ADMIN");
    if (!body.nombre?.trim()) {
      fail("El nombre de la especialidad es obligatorio.", 400, {
        nombre: "El nombre de la especialidad es obligatorio.",
      });
    }
    const specialty = {
      id: data.nextIds.specialty++,
      nombre: body.nombre.trim(),
      descripcion: body.descripcion ?? null,
    };
    data.specialties.push(specialty);
    return specialty;
  }
  if (route === "/admin/doctores" && method === "POST") {
    const user = profile(data, session);
    requireRole(user, "ADMIN");
    const specialty = data.specialties.find(
      ({ id }) => id === Number(body.especialidadId),
    );
    if (!specialty) fail("No encontramos esa especialidad.", 404);

    const doctor = {
      id: data.nextIds.doctor++,
      nombre: body.nombre,
      apellido: body.apellido,
      matriculaNacional: body.matriculaNacional,
      especialidadId: specialty.id,
      especialidadNombre: specialty.nombre,

      // Datos adicionales del perfil.
      fotoUrl: body.fotoUrl?.trim() || null,
      descripcion: body.descripcion?.trim() || null,
    };

    data.doctors.push(doctor);
    return doctor;
  }
  const scheduleMatch = route.match(/^\/admin\/doctores\/(\d+)\/horarios$/);
  if (scheduleMatch && method === "PUT") {
    const user = profile(data, session);
    requireRole(user, "ADMIN");
    const doctorId = Number(scheduleMatch[1]);
    if (!data.doctors.some(({ id }) => id === doctorId)) {
      fail("No encontramos ese profesional.", 404);
    }
    if (!Array.isArray(body)) fail("La agenda debe ser una lista.", 400);
    const schedules = body.map((schedule) => ({
      id: data.nextIds.schedule++,
      ...schedule,
    }));
    data.schedules[doctorId] = schedules;
    return schedules;
  }
  fail("La operación no existe en el modo estático.", 404);
}
