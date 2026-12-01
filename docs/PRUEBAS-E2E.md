# Pruebas end to end

Las pruebas de `e2e/` recorren la aplicación completa: navegador → front compilado → proxy `/api` → back Spring Boot → MySQL 8.4. No usan el modo demo ni datos falsos: cada prueba crea en el back real lo que necesita (especialidad, médico con agenda y paciente) y nunca comparte datos con otra.

## Cómo se ejecutan

En GitHub Actions corren solas en cada push y en cada PR (workflow **E2E con el back real**, `.github/workflows/e2e.yml`). El reporte de Playwright queda como artefacto `reporte-playwright` de la ejecución.

El workflow prueba contra la rama del back que se llama igual que la del front, si existe; si no, contra `main`. Así un cambio que toca los dos repos se prueba junto antes de mergearlo. Para elegir otra rama o commit del back, correr el workflow a mano con `back_ref`. Además, el job falla si el back registra algún "Error inesperado" (un 500) durante las pruebas.

Para correrlas en la compu hacen falta el back y el front levantados:

1. Levantar el back en `http://localhost:8080` con el administrador inicial activado (ver el README del back) y `TURNERA_SESION_COOKIE_SECURE=false`.
2. Compilar y servir el front con el proxy hacia ese back:

   ```bash
   npm run build
   API_TARGET=http://localhost:8080 npx vite preview --port 4173
   ```

3. Correr las pruebas con las credenciales de ese administrador:

   ```bash
   npx playwright install chromium
   E2E_ADMIN_EMAIL=admin@turnera.local E2E_ADMIN_PASSWORD=<clave> npm run test:e2e
   ```

   `npm run test:e2e:api` corre solo las pruebas de la API. `E2E_BASE_URL` cambia la dirección del front y `E2E_WORKERS`, la cantidad de pruebas simultáneas.

## Paralelismo

- **Pruebas:** `fullyParallel` con 4 workers en CI. Cada prueba crea datos únicos (emails, DNI, matrículas y nombres con un sufijo aleatorio), así que corren todas a la vez, también las de un mismo archivo.
- **Proyectos:** las pruebas de la API, las de escritorio y la de celular se reparten entre los mismos workers.
- **Preparación en CI:** el back compila en segundo plano mientras se instalan las dependencias, Chromium y se compila el front. MySQL arranca como servicio del job. Maven, npm y los navegadores de Playwright quedan en caché.
- **CI del front:** lint, tests unitarios y build corren en tres jobs paralelos (`.github/workflows/ci.yml`), separados de las pruebas end to end.

## Qué cubre, punto por punto de la consigna

| Punto de la consigna                                            | Fuente          | Pruebas                                                                     |
| --------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------- |
| Registro con nombre, apellido, mail y contraseña                | TPO             | `api/autenticacion` registro · `ui/cuenta` registro                         |
| Login con mail y contraseña, JWT                                | TPO, cronograma | `api/autenticacion` login · `ui/cuenta` ingreso                             |
| Sesión que sobrevive a F5 con cookie HttpOnly y CSRF            | UVA 5, Clase 07 | `api/autenticacion` sesión por cookie · `ui/cuenta` ingreso                 |
| Autorización por rol (401 y 403)                                | Clase 07        | `api/autenticacion` autorización · `ui/cuenta` roles · `ui/visitante` rutas |
| Códigos 200, 201, 204, 400, 401, 403, 404 y 409                 | Act. 01         | todas las de `api/`                                                         |
| Home con listado y categorías                                   | TPO             | `ui/visitante` inicio · `api/catalogo` especialidades                       |
| Listado alfabético e información filtrada                       | TPO, Act. 01    | `api/catalogo` médicos · `ui/visitante` directorio                          |
| Detalle con imagen y descripción, GET por id                    | TPO, Act. 01    | `api/catalogo` detalle · `ui/visitante` perfil                              |
| Ruta dinámica con `useParams`, Link sin recarga y página 404    | UVA 4           | `ui/visitante` inicio, perfil y rutas                                       |
| Rutas protegidas                                                | Cronograma      | `ui/visitante` rutas · `ui/cuenta` roles                                    |
| Carrito: agregar y quitar                                       | TPO             | `api/carrito-admin` carrito · `ui/paciente` carrito                         |
| Checkout que valida y descuenta la disponibilidad ("stock")     | TPO             | `api/turnos` reserva · `ui/paciente` reserva                                |
| Sin doble asignación del mismo horario                          | MVP             | `api/turnos` reservas simultáneas                                           |
| Mis turnos y cancelación con motivo                             | TPO, MVP        | `api/turnos` cancelación · `ui/paciente` reserva                            |
| Reglas temporales de los estados                                | MVP, Trello     | `api/turnos` agenda del médico · `ui/profesional-admin` agenda              |
| Panel del profesional y sobreturnos                             | MVP             | `api/turnos` sobreturno · `ui/profesional-admin` agenda y sobreturno        |
| Alta de lo publicado (especialidades, médicos con foto, agenda) | TPO             | `api/carrito-admin` altas y agenda · `ui/profesional-admin` administración  |
| Favoritos con Redux por cuenta                                  | UVA 5           | `ui/paciente` favoritos                                                     |
| Maquetado responsive                                            | UVA 4           | `ui/movil` celular                                                          |
| Privacidad: cada paciente ve solo lo suyo                       | MVP             | `api/turnos` privacidad · `api/carrito-admin` carrito                       |

## Problemas del back que encontraron

Arreglados en la rama `fix/hallazgos-e2e` del back. Esta rama del front se mergea después de esa: sin el arreglo, el back de `main` no arranca sin `JWT_EXPIRATION` y acepta DNI inválidos.

- **`JWT_EXPIRATION` no tenía valor por defecto.** El README del back decía que valía 3600000, pero `JwtUtil` leía `@Value("${jwt.expiration}")` sin default, así que fuera de Docker el back no arrancaba sin la variable ("Could not resolve placeholder 'jwt.expiration'"). Ahora usa 3600000 por defecto y el workflow ya no la define.
- **El alta de médicos no validaba el DNI ni el teléfono.** `POST /api/admin/doctores` aceptaba un DNI "1" o "ABC". Ahora exige 7 u 8 dígitos y un teléfono de 6 a 20 dígitos, igual que el registro de pacientes y que el formulario del front. Lo prueba `api/carrito-admin` "DNI de 7 u 8 dígitos y teléfono de 6 a 20 dígitos".
- **Una conexión cortada por el cliente se registraba como error interno.** Cuando el front cancela una búsqueda que ya no necesita (por ejemplo, al cambiar un filtro), el back logueaba "Error inesperado" con el stack trace completo e intentaba responder 500. Ahora lo registra en DEBUG y no responde.

## Lo que no cubren

- La **edición y baja** de médicos, especialidades y pacientes: el back todavía no tiene esos endpoints (tarjeta de Trello en Pendiente).
- La **confirmación conjunta del carrito**: el back no tiene un endpoint de checkout del carrito; la reserva se hace turno por turno desde el perfil.
- **ATENDIDO y AUSENTE** con éxito: el back solo los permite cuando el turno ya terminó, y las pruebas no pueden adelantar el reloj del back. Se verifica que antes de tiempo respondan 409.
