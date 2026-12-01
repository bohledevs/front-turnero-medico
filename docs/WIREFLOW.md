# Mockups y wireflow · Actividad 03

Este documento completa el [prototipo en Figma](https://www.figma.com/design/sG2DFO6kln0dmeYP3QUpFB/Front-turnera-medica) (12 pantallas de escritorio) con lo que faltaba para la Actividad 03:

- el mapa de navegación por rol;
- la relación de cada pantalla y acción con los endpoints reales del backend;
- las pantallas de ingreso, registro y carrito;
- las versiones móviles;
- los estados de carga, vacío, error y confirmación.

Las capturas de `docs/mockups/` salen de la aplicación real en modo demo local (`VITE_DATA_MODE=static`), en escritorio (1366 px) y en móvil (iPhone 13). El diagrama también está exportado en [`wireflow.svg`](wireflow.svg) y [`wireflow.png`](wireflow.png) para incluirlo en el ZIP de entrega.

## Mapa de navegación por rol

```mermaid
flowchart LR
  classDef pub fill:#e8f3ef,stroke:#1f5f52,color:#123;
  classDef pac fill:#eef4ff,stroke:#2f5aa8,color:#123;
  classDef med fill:#fff4e5,stroke:#b26a00,color:#123;
  classDef adm fill:#f6ecff,stroke:#7a3fb0,color:#123;
  classDef modal fill:#ffffff,stroke:#666,stroke-dasharray:4 3,color:#123;

  subgraph Publico[Público, sin sesión]
    INI["/ Inicio<br/>GET /especialidades<br/>GET /doctores"]:::pub
    PRO["/profesionales<br/>GET /doctores?especialidadId&nombre"]:::pub
    DET["/profesionales/:id<br/>GET /doctores/:id<br/>GET /turnos/disponibles?doctorId&fecha"]:::pub
    FAV["/favoritos<br/>Redux, sin API"]:::pub
    LOG["/ingresar<br/>POST /auth/login"]:::pub
    REG["/registro<br/>POST /auth/register"]:::pub
  end

  subgraph Paciente[PACIENTE]
    ELI{{"Guardar o reservar<br/>POST /turnos/reservar<br/>POST /carrito/items"}}:::modal
    CAR["/carrito<br/>GET /carrito<br/>DELETE /carrito/items/:id"]:::pac
    MIS["/mis-turnos<br/>GET /turnos"]:::pac
    CANP{{"Cancelar turno<br/>PATCH /turnos/:id/estado<br/>CANCELADO_PACIENTE"}}:::modal
  end

  subgraph Medico[MEDICO y ADMIN]
    AGE["/agenda<br/>GET /turnos?doctorId&fecha&estado"]:::med
    EST{{"Cambiar estado<br/>PATCH /turnos/:id/estado<br/>CONFIRMADO, ATENDIDO, AUSENTE, CANCELADO_*"}}:::modal
    SOB{{"Agregar sobreturno<br/>POST /turnos/sobreturno"}}:::modal
  end

  subgraph Admin[ADMIN]
    ADM["/administracion<br/>GET /doctores · GET /especialidades"]:::adm
    ALTP{{"Agregar profesional<br/>POST /admin/doctores"}}:::modal
    ALTE{{"Agregar especialidad<br/>POST /admin/especialidades"}}:::modal
    AGS{{"Agenda semanal<br/>PUT /admin/doctores/:id/horarios"}}:::modal
  end

  INI --> PRO --> DET
  INI --> LOG
  LOG <--> REG
  REG -->|alta ok| LOG
  PRO <--> FAV
  DET -->|elige horario sin sesión| LOG
  LOG -->|PACIENTE| MIS
  LOG -->|MEDICO| AGE
  LOG -->|ADMIN| ADM
  DET -->|elige horario con sesión| ELI
  ELI -->|reserva 201| MIS
  ELI -->|al carrito 201| CAR
  CAR -->|ver profesional| DET
  MIS --> CANP --> MIS
  MIS -->|Reservar un turno| PRO
  AGE --> EST --> AGE
  AGE --> SOB --> AGE
  ADM --> ALTP --> ADM
  ADM --> ALTE --> ADM
  ADM --> AGS --> ADM
  ADM --> AGE
```

Todos los endpoints llevan el prefijo `/api`. Las rutas protegidas redirigen a `/ingresar` si no hay sesión. Si la sesión pertenece a otro rol, muestran "Este espacio pertenece a otro perfil".

La sesión viaja en una cookie HttpOnly que pone `POST /auth/login`. Al recargar la página, `GET /auth/me` la recupera y `POST /auth/logout` la borra. Los pedidos que modifican datos mandan el token CSRF en el header `X-XSRF-TOKEN`. Un 401 en una ruta protegida cierra la sesión y vuelve al ingreso (ver [persistencia-sesion.md](persistencia-sesion.md)).

## Pantallas, roles y endpoints

| Pantalla | Ruta | Rol | Operaciones del backend | Figma | Escritorio | Móvil |
| --- | --- | --- | --- | --- | --- | --- |
| Inicio | `/` | Público | `GET /especialidades`, `GET /doctores` | Turnera · Desktop | [ver](mockups/01-inicio-escritorio.jpg) | [ver](mockups/01-inicio-movil.jpg) |
| Ingreso | `/ingresar` | Público | `POST /auth/login` | No está | [ver](mockups/02-ingresar-escritorio.jpg) | [ver](mockups/02-ingresar-movil.jpg) |
| Registro de paciente | `/registro` | Público | `POST /auth/register` | No está | [ver](mockups/03-registro-escritorio.jpg) | [ver](mockups/03-registro-movil.jpg) |
| Directorio de profesionales | `/profesionales` | Público | `GET /doctores?especialidadId&nombre`, `GET /especialidades` | Directorio desktop | [ver](mockups/04-profesionales-escritorio.jpg) | [ver](mockups/04-profesionales-movil.jpg) |
| Perfil y disponibilidad | `/profesionales/:id` | Público | `GET /doctores/:id`, `GET /turnos/disponibles?doctorId&fecha` | Perfil y disponibilidad | [ver](mockups/05-profesional-disponibilidad-escritorio.jpg) | [ver](mockups/05-profesional-disponibilidad-movil.jpg) |
| Guardar o reservar | Modal del perfil | PACIENTE | `POST /turnos/reservar`, `POST /carrito/items` | Confirmar turno | [ver](mockups/05b-guardar-o-reservar-escritorio.jpg) | [ver](mockups/05b-guardar-o-reservar-movil.jpg) |
| Mis turnos | `/mis-turnos` | PACIENTE | `GET /turnos`, `PATCH /turnos/:id/estado` (cancelar) | Mis turnos + Modal cancelar | [ver](mockups/06-mis-turnos-escritorio.jpg) | [ver](mockups/06-mis-turnos-movil.jpg) |
| Agenda profesional | `/agenda` | MEDICO, ADMIN | `GET /turnos`, `PATCH /turnos/:id/estado`, `POST /turnos/sobreturno` | Agenda médica + Modal | [ver](mockups/07-agenda-profesional-escritorio.jpg) | [ver](mockups/07-agenda-profesional-movil.jpg) |
| Administración | `/administracion` | ADMIN | `POST /admin/doctores`, `POST /admin/especialidades`, `PUT /admin/doctores/:id/horarios` | Administración (profesionales, especialidades, agenda, modal) | [ver](mockups/08-administracion-escritorio.jpg) | [ver](mockups/08-administracion-movil.jpg) |
| Carrito de turnos | `/carrito` | PACIENTE | `GET /carrito`, `DELETE /carrito/items/:id` | No está | [ver](mockups/09-carrito-escritorio.jpg) | [ver](mockups/09-carrito-movil.jpg) |
| Favoritos | `/favoritos` | Público | Ninguna: estado en Redux Toolkit, guardado por cuenta en el navegador | No está | — | — |

### Estado y datos en Redux

Ninguna pantalla llama a la API directamente: cada una despacha un thunk (`createAsyncThunk` con Axios) y lee el resultado con `useSelector`.

| Slice | Qué guarda | Lo usan |
| --- | --- | --- |
| `auth` | Usuario y estado de la sesión (iniciar, restaurar, cerrar, registrar) | Ingreso, registro, menú y rutas protegidas |
| `doctores` | Listado, perfil por id, altas y agendas | Inicio, directorio, perfil, agenda, administración y carrito |
| `especialidades` | Listado, especialidad por id y altas | Inicio, directorio y administración |
| `turnos` | Disponibilidad, reserva, listado, cambios de estado y sobreturnos | Perfil, mis turnos y agenda |
| `filtrosTurnos` | Período, fecha, estado, profesional y página | Mis turnos y agenda |
| `carrito` | Carrito del paciente, agregar y quitar turnos | Perfil, carrito y menú |
| `favoritos` | Profesionales marcados por cada cuenta | Directorio, favoritos y menú |

### Transiciones de estado desde el front

| Rol | Desde RESERVADO | Desde CONFIRMADO |
| --- | --- | --- |
| PACIENTE | CANCELADO_PACIENTE | CANCELADO_PACIENTE |
| MEDICO | CONFIRMADO, CANCELADO_MEDICO | ATENDIDO, AUSENTE, CANCELADO_MEDICO |
| ADMIN | CONFIRMADO, CANCELADO_MEDICO, CANCELADO_PACIENTE | ATENDIDO, AUSENTE, CANCELADO_MEDICO, CANCELADO_PACIENTE |

AUSENTE y las cancelaciones piden un motivo. El backend además aplica las reglas temporales: solo se confirma o se cancela antes del inicio, y solo se marca ATENDIDO o AUSENTE cuando el turno terminó. Si no se cumplen, el front muestra el mensaje del 409 que devuelve la API.

### Rutas sin pantalla propia

Estas rutas existen en el backend, pero no tienen una pantalla aparte:

- `POST /pacientes`: es un alta de paciente equivalente a `POST /auth/register`. El front usa `/auth/register`.
- `POST /doctores` y `POST /especialidades`: son altas equivalentes a las de `/admin/...`. El front usa las de administración, protegidas para ADMIN.
- `GET /turnos/:id`, `GET /especialidades/:id` y `GET /carrito/:id`: el cliente de la API y los slices las tienen, pero ninguna pantalla muestra un turno, una especialidad o un carrito sueltos.

## Estados de la interfaz

| Estado | Cómo se ve | Captura |
| --- | --- | --- |
| Carga | Indicador "Cargando información…" mientras llega la respuesta | [estado-carga](mockups/estado-carga-escritorio.jpg) |
| Vacío | Mensaje con sugerencia, por ejemplo "No encontramos profesionales" | [estado-vacio](mockups/estado-vacio-escritorio.jpg) |
| Error de recurso | Aviso de que no se pudo cargar, con botón "Volver a intentar" | [estado-error](mockups/estado-error-escritorio.jpg) |
| Error de formulario | Campos marcados con el mensaje de validación de cada uno | [estado-error-formulario](mockups/estado-error-formulario-escritorio.jpg) |
| Confirmación | Aviso de éxito al volver a "Mis turnos" después de reservar | [estado-confirmacion](mockups/estado-confirmacion-escritorio.jpg) |

## Diferencias entre el Figma y la implementación

- **Ingreso y registro:** no tienen pantallas en el Figma. Las de la aplicación siguen el mismo estilo de tarjeta dividida y quedan documentadas con las capturas de arriba.
- **Móvil:** el Figma es solo de escritorio. La versión móvil es responsive: menú hamburguesa, tarjetas en una columna y formularios a ancho completo. Se verificó con las capturas en iPhone 13.
- **Favoritos:** la pantalla se agregó en la UVA 5 con Redux Toolkit y no figura en el Figma.
- **Carrito:** la pantalla y el botón "Agregar al carrito" se sumaron después del Figma, cuando el backend incorporó `/api/carrito`. Guardar un horario no lo reserva: la reserva se hace desde el perfil.
- **Guardar o reservar:** en el Figma es el modal "Confirmar turno" con un solo botón. En la aplicación el mismo modal permite reservar o agregar el horario al carrito.
- **Fotos de los profesionales:** el perfil, el directorio y el carrito muestran la foto del médico; si no tiene, se ven sus iniciales como en el Figma.
- **Fuente de datos:** el pie de página de la aplicación permite alternar entre la demo local y la API real. Es una herramienta de desarrollo y no forma parte del diseño.
