import { expect } from "@playwright/test";

// Cliente mínimo de la API para preparar datos y verificar contratos.
// Va por el proxy /api del front, igual que el navegador.
export const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:4173";
export const API_URL = process.env.E2E_API_URL || BASE_URL + "/api";
export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL || "admin.e2e@turnera.test",
  password: process.env.E2E_ADMIN_PASSWORD || "ClaveAdminE2E2026",
};
export const CLAVE = "ClaveSegura2026";
export const ZONA = "America/Argentina/Buenos_Aires";
export const DIAS = [
  "LUNES",
  "MARTES",
  "MIERCOLES",
  "JUEVES",
  "VIERNES",
  "SABADO",
  "DOMINGO",
];

export async function llamar(
  ruta,
  { method = "GET", token, body, headers = {} } = {},
) {
  const response = await fetch(API_URL + ruta, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const texto = await response.text();
  let data = null;
  try {
    data = texto ? JSON.parse(texto) : null;
  } catch {
    data = texto;
  }
  return { status: response.status, data, headers: response.headers };
}

// expect con el cuerpo de la respuesta en el mensaje, para entender un fallo sin abrir logs.
export function esperarStatus(respuesta, status) {
  expect(
    respuesta.status,
    `status inesperado: ${JSON.stringify(respuesta.data)}`,
  ).toBe(status);
  return respuesta.data;
}

// Identificadores únicos: las pruebas corren en paralelo y nunca comparten datos.
export function uid() {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  ).toUpperCase();
}
export function nuevoDni() {
  return String(20000000 + Math.floor(Math.random() * 79999999));
}

export function hoyBA() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(
    new Date(),
  );
}
export function sumarDias(fecha, dias) {
  const d = new Date(fecha + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function diaSemana(fecha) {
  // getUTCDay: 0 = domingo.
  return DIAS[(new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7];
}
export const nombreCompleto = (persona) =>
  `${persona.nombre} ${persona.apellido}`;

export async function login(email, password = CLAVE) {
  const data = esperarStatus(
    await llamar("/auth/login", {
      method: "POST",
      body: { email, password },
    }),
    200,
  );
  return data;
}

export async function crearEspecialidad(
  admin,
  nombre = "Especialidad " + uid(),
) {
  return esperarStatus(
    await llamar("/admin/especialidades", {
      method: "POST",
      token: admin.token,
      body: { nombre, descripcion: "Especialidad creada por las pruebas E2E." },
    }),
    201,
  );
}

export async function crearMedico(admin, especialidadId, datos = {}) {
  const u = uid();
  const body = {
    dni: nuevoDni(),
    nombre: "Nora" + u,
    apellido: "Prueba",
    email: `medico.${u.toLowerCase()}@turnera.test`,
    password: CLAVE,
    telefono: null,
    matriculaNacional: "E2E-" + u,
    especialidadId,
    fotoUrl: "https://fotos.turnera.test/medicos/" + u.toLowerCase() + ".jpg",
    descripcion: "Profesional de prueba " + u + ". Atiende adultos y niños.",
    ...datos,
  };
  const medico = esperarStatus(
    await llamar("/admin/doctores", {
      method: "POST",
      token: admin.token,
      body,
    }),
    201,
  );
  return { ...body, ...medico };
}

// Por defecto, todos los días de 08:00 a 20:00 con turnos de 30 minutos:
// así siempre hay horarios libres en los próximos días, sin importar cuándo corre la prueba.
export function agendaCompleta(desde = "08:00", hasta = "20:00", minutos = 30) {
  return DIAS.map((diaSemana) => ({
    diaSemana,
    horaInicio: desde + ":00",
    horaFin: hasta + ":00",
    duracionTurnoMinutos: minutos,
  }));
}

export async function cargarAgenda(
  admin,
  doctorId,
  horarios = agendaCompleta(),
) {
  const respuesta = await llamar(`/admin/doctores/${doctorId}/horarios`, {
    method: "PUT",
    token: admin.token,
    body: horarios,
  });
  expect(
    [200, 201],
    `status inesperado: ${JSON.stringify(respuesta.data)}`,
  ).toContain(respuesta.status);
  return respuesta.data;
}

export async function registrarPaciente(datos = {}) {
  const u = uid();
  const body = {
    dni: nuevoDni(),
    nombre: "Pilar" + u,
    apellido: "Paciente",
    email: `paciente.${u.toLowerCase()}@turnera.test`,
    password: CLAVE,
    // El teléfono también es único en el sistema: se deja vacío.
    telefono: null,
    fechaNacimiento: "1990-05-10",
    ...datos,
  };
  const paciente = esperarStatus(
    await llamar("/auth/register", { method: "POST", body }),
    201,
  );
  const sesion = await login(body.email, body.password);
  return { ...body, ...paciente, token: sesion.token };
}

// Fecha y hora actual de Buenos Aires más un margen, en el formato de la API (AAAA-MM-DDTHH:MM:SS).
export function ahoraBA(minutosDeMargen = 0) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(Date.now() + minutosDeMargen * 60_000))
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}:${partes.second}`;
}

// Primer día (desde hoy, en Buenos Aires) con horarios libres para el médico.
// Se saltean los que empiezan en menos de una hora: la prueba no puede quedar con un horario vencido.
export async function horariosLibres(doctorId, dias = 7) {
  const hoy = hoyBA();
  const limite = ahoraBA(60);
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDias(hoy, i);
    const slots = esperarStatus(
      await llamar(`/turnos/disponibles?doctorId=${doctorId}&fecha=${fecha}`),
      200,
    ).filter((slot) => slot.fechaHoraInicio > limite);
    if (slots.length) return { fecha, slots };
  }
  throw new Error("El médico " + doctorId + " no tiene horarios libres");
}

export async function reservar(paciente, doctorId, fechaHoraInicio) {
  return llamar("/turnos/reservar", {
    method: "POST",
    token: paciente.token,
    body: { doctor: { id: doctorId }, fechaHoraInicio },
  });
}

export async function cambiarEstado(actor, turnoId, estadoDestino, motivo) {
  return llamar(`/turnos/${turnoId}/estado`, {
    method: "PATCH",
    token: actor.token,
    body: { estadoDestino, motivo: motivo ?? null },
  });
}

// Especialidad propia, médico con agenda (y su sesión) y un paciente con sesión.
export async function crearEscenario(admin) {
  const especialidad = await crearEspecialidad(admin);
  const medico = await crearMedico(admin, especialidad.id);
  await cargarAgenda(admin, medico.id);
  const sesionMedico = await login(medico.email, medico.password);
  const paciente = await registrarPaciente();
  return {
    especialidad,
    medico: { ...medico, token: sesionMedico.token },
    paciente,
  };
}
