# AI_USAGE — hexablock-api

> Registro del uso de herramientas de IA en el repositorio del backend, como exige el enunciado §7.2. Se actualiza **en cada PR que use IA** (RNF-62, SEC-AGT-08, plantilla de PR).
>
> Las tareas de planificación que producen documentos compartidos aparecen **con el mismo ID** en el `AI_USAGE.md` de `hexablock-app`. Faltan IA-04, IA-06, IA-10 e IA-11 porque solo afectan a la app.
>
> **Última actualización:** 2026-12-14 (IA-335)

---

## 1. Herramientas utilizadas

| Herramienta | Versión o modelo | Rol en el flujo de trabajo | Quién la usa |
|---|---|---|---|
| **Claude** (claude.ai, conversación con herramientas de agente: archivos, terminal, git) | **Claude Opus 5.5** (`claude-opus-5-5`) desde el 12-11-2026. Conversaciones anteriores: Claude Opus, en el chat de claude.ai (no en Claude Code) | Planificación: propone opciones con ventajas y desventajas, redacta los documentos de `docs/`, verifica los ejemplos de reglas con código, revisa la coherencia entre documentos y sube los cambios por rama y PR | DanielHaro28 |
| **Claude Code** | Extensión de VS Code 2.1.336 (la actual al 04-12), con Claude Opus 5.5 (`claude-opus-5-5`) y Claude Sonnet 5.5 (`claude-sonnet-5-5`) según cada entrada | Herramienta principal de implementación (ADR-001 §2.6), con los permisos de `.claude/settings.json`; en el backend, sin acceso a credenciales de AWS ni a la clave SSH de EC2 (SEC-AGT-03) | Todo el equipo |
| **Antigravity** (Google) | **Gemini 4 Neon** (High y Medium) y **Gemini Flash** (subagentes de pruebas y revisión), usada en `hexablock-api` (IA-319 a IA-335) y en `hexablock-app` (#142, #147) | Segunda herramienta de agente, con las condiciones de `docs/ai/APPROVED-TOOLS.md` (D-159): implementación de historias, subagentes de pruebas, arquitectura y seguridad, y documentación | DanielHaro28 |
| **OpenAI Codex** | **GPT-6** | Generación y mejora de diagramas D2 (`docs/diagrams/d2/`), ajuste de límites entre adaptadores y dominio en ESLint/D2 y revisión documental (IA-325, IA-333, IA-334) | DanielHaro28 |

## 2. Cómo aplicamos las buenas prácticas (§7.3)

| Práctica del enunciado | Cómo la aplicamos |
|---|---|
| Prompts claros, con contexto y restricciones | Cada conversación empieza con `docs/ai/PROMPT-NUEVA-CONVERSACION.md`, que adjunta el contexto (`docs/ai/CONTEXTO-CONVERSACION.md`, `docs/PENDIENTES.md`, el enunciado) y fija las reglas de trabajo |
| Revisión crítica del resultado | Todo entra por PR con la checklist de autorrevisión (`.github/pull_request_template.md`); la revisión de un compañero es recomendada (D-24) |
| Pruebas del resultado | Los ejemplos de reglas (`E-*`) se verifican con el simulador `tools/reference-sim/` de `hexablock-app` antes de escribirlos y se convierten en pruebas; los diagramas Mermaid se renderizan antes de entregarlos |
| Commits granulares | Conventional Commits en inglés, commits chicos; los commits hechos con ayuda de Claude llevan el trailer `Co-Authored-By: Claude …` |
| La IA no decide el diseño | La IA propone y recomienda; el equipo decide. Las decisiones abiertas quedan en `hexablock-app/docs/PENDIENTES.md` §1.1 y las cerradas, con ID y fecha, en `docs/DECISIONES.md` de cada repo |
| Sin información sensible en los prompts | No se pegan credenciales, tokens, claves ni datos de usuarios (SEC-AGT-02, SEC-AGT-03). Ninguna máquina de desarrollo guarda credenciales de producción |
| Citar las fuentes | Sección 5 de este archivo |

## 3. Registro de uso por tarea

### IA-01 · Stack tecnológico (ADR-001) — compartido

| Campo | Contenido |
|---|---|
| Fecha | Hasta el 11-11-2026 |
| Herramienta | Claude Opus, en el chat de claude.ai (no en Claude Code) |
| Prompt | _Paráfrasis reconstruida a partir del documento resultante; la transcripción no se registró:_ "Proponer el stack de la app y del backend que cumpla el enunciado, con ventajas, desventajas y alternativas descartadas" |
| Resultado | `docs/adr/ADR-001-tech-stack.md`, revisiones 1.0 a 1.6 |
| Modificaciones del equipo | Repos en la cuenta personal de DanielHaro28 en lugar de una organización (rev. 1.3, D-01); repos públicos confirmados con el profesor (P-01); sin aprobación obligatoria en los PR (rev. 1.6, D-24) |
| Lecciones | La IA propuso Mermaid para todos los diagramas (rev. 1.2), pero Mermaid no dibuja la "notación UML de plantilla" que exige §4.1; se volvió a PlantUML para el diagrama de clases (rev. 1.4). Hay que contrastar cada propuesta con la letra del enunciado |

### IA-02 · Línea base de seguridad (SECURITY-BASELINE) — compartido

| Campo | Contenido |
|---|---|
| Fecha | Hasta el 11-11-2026 |
| Herramienta | Claude Opus, en el chat de claude.ai (no en Claude Code) |
| Prompt | _Paráfrasis reconstruida; la transcripción no se registró:_ "Definir los controles de seguridad del proyecto alineados con OWASP, con prioridad y forma de verificarlos" |
| Resultado | `docs/security/SECURITY-BASELINE.md`: controles SEC-API, SEC-WEB, SEC-MOB y SEC-AGT, y 13 pruebas de seguridad con nombre |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La sección de agentes (SEC-AGT) obliga a tratar a la propia IA como un riesgo: permisos acotados y sin credenciales de producción en las máquinas de desarrollo |

### IA-03 · Requisitos: glosario, reglas de negocio, RF/RNF, historias y trazabilidad — compartido en parte

| Campo | Contenido |
|---|---|
| Fecha | Hasta el 11-11-2026 |
| Herramienta | Claude Opus, en el chat de claude.ai (no en Claude Code) |
| Prompt | _Paráfrasis reconstruida; la transcripción no se registró:_ "A partir del enunciado y de nuestras historias v1, escribir las reglas de negocio de las 4 variantes y las topologías, los requisitos y las historias con criterios de aceptación, y la trazabilidad" |
| Resultado | `docs/requirements/` del backend: los documentos compartidos y la versión API de requisitos, historias (9) y trazabilidad. Las historias v1 del equipo (28-10-2026) se reemplazaron por `04-HISTORIAS.md` |
| Modificaciones del equipo | Lo que el enunciado no fijaba lo decidió el equipo: D-04, D-08 a D-18 y D-25. Las preguntas al profesor (P-01 a P-13) se resolvieron antes de cerrar las reglas |
| Lecciones | Convertir cada regla ambigua en una decisión con ID evita que la IA "rellene" huecos del enunciado por su cuenta |

### IA-05 · Arquitectura general (ARQ-00 y ARQ-01-API) — ARQ-00 compartido

| Campo | Contenido |
|---|---|
| Fecha | Hasta el 11-11-2026 |
| Herramienta | Claude Opus, en el chat de claude.ai (no en Claude Code) |
| Prompt | _Paráfrasis reconstruida; la transcripción no se registró:_ "Proponer la arquitectura del sistema y del backend en Clean Architecture" |
| Resultado | `docs/architecture/ARQ-00-SISTEMA.md` y `ARQ-01-API-GENERAL.md`, con las propuestas ARQ-S-* y ARQ-B-* |
| Modificaciones del equipo | Las propuestas D-22 (estructura del backend) y D-23 (contrato y ejemplos compartidos) siguen abiertas |
| Lecciones | El servidor no ejecuta reglas de juego: la IA tiene que respetar esa frontera al proponer validaciones (D-19) |

### IA-07 · Revisión de integridad de todos los documentos — compartido

| Campo | Contenido |
|---|---|
| Fecha | 12-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "Hola esta es la continuacion de la conversacion del proyecto el promt para que continues esta en el .md" (con `PROMPT-NUEVA-CONVERSACION.md` y los zips de `docs/` adjuntos). Después: "disculpa ahi te pase el documento, revisa que todos los documentos tengan integridad con los otros y estan hablando el mismo proyecto en el cual dejamos en el punto la conversacion de ayer" (con el enunciado adjunto) |
| Resultado | Chequeo automático de IDs citados, nueva verificación de los 59 ejemplos con el simulador, renderizado de los 17 diagramas Mermaid y corrección de 15 archivos entre los dos repos (detalle en `hexablock-app/docs/ai/CONTEXTO-CONVERSACION.md` §4). Hallazgo de fondo: la propuesta D-27 contradecía la letra del enunciado §5.2 |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La revisión encontró errores que la misma IA había introducido en los borradores (ver §4.2). Revisar los documentos contra el enunciado de forma periódica vale la pena |

### IA-08 · Subir la planificación a GitHub (ramas, commits y PR) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con acceso a los repos |
| Prompt | Literal: "OK tu puedes pushear cada cambio a estos repos" (con las URL de los dos repos); "intentalo ahora"; "Ok, pero estas siguiendo la nomeclatura de como tienes que poner commit y PR del documento enunciado?" |
| Resultado | Rama `docs/planning-baseline` en cada repo con 2 commits (la línea base del 11-11 y la revisión del 12-11) y el PR #1 en cada repo |
| Modificaciones del equipo | El dueño de los repos dio acceso a la app de Claude en GitHub después del primer intento, que GitHub rechazó (403) |
| Lecciones | La primera versión de los PR no usaba la plantilla del repo y su título no llevaba ámbito; se corrigió tras la pregunta del usuario (ver §4.2). Como `main` solo admite *squash*, el título del PR es el commit que queda en `main` y tiene que cumplir Conventional Commits |

### IA-09 · Este archivo — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "si prepara el AI USAGE para los 2 Repositorios" |
| Resultado | `AI_USAGE.md` en la raíz de los dos repos (A-03) |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA no puede registrar lo que no vio: las conversaciones anteriores al 12-11 tienen que completarse con sus transcripciones |

### IA-12 · Cierre del Paso 3 y archivo de decisiones por repo — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "Cierra D-29 a D35, y vamos a reorganizar algo todas las desiciones tomadas hasta ahora a un documento nuevo para cada repositorio, es decir cada repo debe tener su archivo de desiciones, despues haz el merge y vamos con el paso 4" |
| Resultado | D-29 a D-35 cerradas (ARQ-02 pasa a "decidido"). `docs/DECISIONES.md` nuevo en cada repo: 38 decisiones en la app y 15 en la API. Se generaron con un script desde una sola lista, así que las compartidas tienen el mismo texto en los dos. `PENDIENTES.md` queda solo con las abiertas y se actualizaron las referencias de los demás documentos |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | D-35 dejaba sin resolver cómo proteger el Template Method; en lugar de decidirlo, la IA lo separó en una decisión abierta nueva (D-36) con recomendación |

### IA-13 · Cierre de D-21 y D-22 contra el enunciado; D-36 y D-37 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "D21 acepto tu recomendacion mientras cumpla lo que dice en el enunciado de carpetas y arquitectura / D22 acepto tu recomendacion mientras cumpla lo que dice en el enunciado de carpetas y arquitectura / D23 explicame mas / d37 y que pasa si cierro el proceso en segundo plano?" |
| Resultado | Comparación de D-21 y D-22 con el enunciado §3.4, §3.5 y §4. D-21 y D-22 cerradas; en D-22, `infrastructure/` queda solo con adaptadores (capa 3) y la capa 4 se nombra aparte. D-36 cambia de recomendación (sin `package:meta`, porque §3.4 prohíbe dependencias externas en la capa 1). D-37 registrada como abierta, con recomendación |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | Revisar una recomendación contra la letra del enunciado puede cambiarla: la de D-36 (del día anterior) contradecía §3.4 |

### IA-14 · Cierre de D-23 y D-37 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "Me gusta las 2 recomendaciones cierralas modifica los documentos que tengas que modificar y vamos al paso 4" |
| Resultado | D-23 cerrada (contrato en `hexablock-api/docs/contracts/` con copia verificada por CI en la app; ARQ-S-05 y ARQ-B-05). D-37 cerrada: reglas RN-COM-33 a 35 nuevas, RN-COM-32 confirmada, RF-64 pasa a Must, criterio nuevo en NAV-04, puerto `ISavedGameRepository`, tabla `saved_games` en el ADR (rev. 1.9) y término "Partida guardada" en el glosario |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | Una pregunta del usuario ("¿qué pasa si cierro la app?") destapó un requisito que faltaba: guardar la partida en curso |

### IA-15 · Paso 4: arquitectura detallada, diagramas y EXTENSIBILITY — compartido

| Campo | Contenido |
|---|---|
| Fecha | 17-11 al 19-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal, en orden: "Explicame todas por que no entiendo algunas"; "D38 es la mejor manera que se puede hacer eso? / D39 que otras maneras tenemos de manejar ese errores / D40 me gusta la recomendacion, pero cofuncionaria lo de la sesion y el registro con todo lo que tenemos / D41 me gusta como esta / D42 sigamos esa propuesta / D43 hazlo en mermaid"; "Ok me gustan las propuestas para D-43 yo puedo instalar la extension y generar los UML" |
| Resultado | D-38 a D-43 cerradas. `ARQ-03-APP-DETALLE.md` y `ARQ-03-API-DETALLE.md`; `docs/diagrams/` en los dos repos (`capas.mmd` en los dos y `extensibilidad.mmd` en la app, con imágenes generadas y revisadas; `clases.puml` en los dos); `docs/EXTENSIBILITY.md` |
| Modificaciones del equipo | El usuario pidió Mermaid para todos los diagramas; la IA advirtió que reabría P-11 (notación UML de plantilla) y el usuario eligió PlantUML para el de clases, generado por él (R-04) |
| Lecciones | La IA no pudo dibujar PlantUML (sin la herramienta ni red para instalarla): los `.puml` quedan sin verificar hasta R-04. El diagrama de extensibilidad necesitó cuatro intentos hasta que Mermaid dejó el motor en el centro. Al aplicar D-39 al backend, la IA precisó su texto: allí la salida uniforme la da el filtro global de NestJS, no un `Result` |

### IA-16 · Paso 5: decisiones de los contratos — compartido

| Campo | Contenido |
|---|---|
| Fecha | 19-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal, en orden: "Ok sube los sube y aprueba los PR que necesites y acuerdate que las deciones van en documentos separados en los repos, y comenzemos el paso 5"; "D19 no entiendo por que nosotros subimos niveles con el endpoint entonces no enitneod eso de verificar / D27La recomendacion / D44 A / D45B / D46 A si sigue convenciones internacionales / D47 recomiendame con el conetxto de todo que tenemos / D48 Que pasaria si son batantes niveles pensando a futuro / D49 Ok me gusta pero lo mismo con lo de arriba que pasa cuando tiene mucho niveles / D50 A" |
| Resultado | PR del Paso 4 fusionados (app #6, api #4). D-27, D-44, D-45, D-46 y D-50 cerradas en el `DECISIONES.md` de cada repo; regla nueva RN-COM-109 (nombre visible único); rutas con `/v1` en los documentos. D-19 explicada otra vez; D-47 recomendada con el contexto; D-48 y D-49 revisadas pensando en miles de niveles; D-51 nueva (errores según RFC 9457) |
| Modificaciones del equipo | El usuario condicionó D-46 a que siga convenciones internacionales y pidió revisar D-48 y D-49 pensando en el crecimiento. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | Al buscar las convenciones de D-46, la IA encontró que el formato de errores de D-39 era propio y no el estándar del IETF (RFC 9457), y lo propuso como D-51 en vez de cambiarlo por su cuenta. La pregunta por muchos niveles cambió dos recomendaciones: la lista completa y el envío del progreso completo funcionan con 25 niveles pero no escalan |

### IA-17 · Paso 5: D-48 y D-49 cerradas; revisión de errores contra estándares — compartido

| Campo | Contenido |
|---|---|
| Fecha | 19-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con búsqueda web |
| Prompt | Literal: "D46 vamos a hacer una cosa, necesito que D39 siga formatos internacionales de ISO o otros agentes verificados, tambien pensando en seguridad sobre como mostrar los errores quiero que verifiques eso en todo lo que se a hecho, despues de eso dime una recomendacion tomando esto en cuenta. / D47 ok entiendo, pero no entiendo eso de celda q r si las celdas van a tener otras cosas por juego no? / D48 acepto la recomendacion B / D49 Acepto la recomendacion B" |
| Resultado | D-48 y D-49 cerradas: regla nueva RN-COM-77 (descarga por cambios), RN-COM-86 reescrita (solo lo que cambió), ARQ-S-04, tablas Drift en el ADR y en ARQ-01-APP, `LEVEL.updatedAt` en el modelo del servidor, RF-63, 72, 80 e historias API-03 y LVL-01. Revisión de los 8 lugares que describen errores, contrastada con RFC 9457, 9110, 6750 y 6585, OWASP (ASVS, WSTG, Top 10 2025) y MITRE CWE: 6 cosas ya cumplen y 8 faltan; quedan en D-51 con recomendación |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA verificó cada estándar en su fuente (rfc-editor.org, owasp.org, cwe.mitre.org) antes de citarlo. Aclaró que no existe una norma ISO para el formato de errores HTTP en lugar de inventar una. La revisión encontró una inconsistencia propia: dos estilos de código de error introducidos en pasos distintos |

### IA-18 · Paso 5: contratos y modelos de datos — compartido

| Campo | Contenido |
|---|---|
| Fecha | 19-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con búsqueda web |
| Prompt | Literal: "D39 y D51 vamos con la B, aunque no es un riesgo de seguridad mandar el https? / D47 mientras se cumpla que se guarden cosas distintas para distintos tipos de juegos y vamos con el paso 5" |
| Resultado | D-39 (backend), D-47 y D-51 cerradas y aplicadas en todos los documentos. `docs/contracts/` en la API (copia idéntica en la app): `openapi.yaml` 3.1 con 9 operaciones, 5 JSON Schema, 13 ejemplos compartidos (E-HF-NIVEL, E-COM-2, E-COM-3 y otros) y `check_contracts.py`. `ARQ-04-API-DATOS.md` y `ARQ-04-APP-DATOS.md` con sus diagramas `datos.mmd`. D-52 nueva (política de contraseñas, NIST SP 800-63B rev. 4) |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA verificó en el RFC 9457 la respuesta sobre la URI `https` de `type` antes de contestar. El verificador del contrato pasó a la primera, así que se le hicieron 6 pruebas de mutación (consolidado erróneo, `$ref` roto, 429 sin `Retry-After`, ranking desordenado, pila fuera del tablero, `code` distinto de `type`) y las detectó todas. Al escribir el contrato aparecieron dos huecos que no estaban decididos: la política de contraseñas (se registró como D-52 en vez de inventarla) y dos códigos de conflicto de niveles (`level-exists`, `stale-version`). Se cambió la fecha por una secuencia (`change_seq`) para el cursor, porque dos fechas pueden coincidir |

### IA-19 · Cierre de D-19 y D-52 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 19-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "D19 vamos con la A / D52 acepto tu recomendacion" |
| Resultado | D-19 y D-52 en el `DECISIONES.md` de cada repo. RN-COM-76 pasa a acordada; la política de contraseñas queda en SEC-API-02, en la historia API-01 de los dos repos y en `openapi.yaml` (sin la marca de pendiente). Se corrigió `05-TRAZABILIDAD.md` de los dos repos, que todavía listaba como abiertas decisiones ya cerradas |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | Al buscar cada cita de las dos decisiones, la IA encontró una lista de decisiones abiertas desactualizada. Ninguna revisión anterior la había detectado, porque el verificador de IDs solo confirma que un ID existe, no si su estado es el correcto |

### IA-21 · Paso 6: cierre de D-54, D-55, D-57 a D-59 y explicaciones — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con búsqueda web |
| Prompt | Literal: "D53 quisiera un generador de niveles, aunque podemos discutir mas esta opcion dame recomendaciones / D54 Me gusta tu propuesta / D55 me gusta tu propuesta / D56 que es los dobles de pruebas, mocks y todo eso y que me recomiendas / D57 vamos con la A, aunque no consumiera mas de CI o es negible? / D58 vamos con la A / D59 creo que con la C y el equipo puede ajustar, aunque puede quedar a cambio / D60 explicame mas esto / D36 expicame mas esto" |
| Resultado | D-54, D-55, D-57, D-58 y D-59 en el `DECISIONES.md` de cada repo (D-54 y D-55 solo en la app). D-53 reescrita con cuatro opciones para un generador y la recomendación de preguntar al profesor. Explicaciones de dobles de prueba (D-56), de RN-HS-21 con un ejemplo calculado (D-60) y de la protección del Template Method (D-36) |
| Modificaciones del equipo | El usuario eligió C en D-59 en lugar de la recomendación B, aceptando el riesgo y dejando abierto el cambio. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA verificó en GitHub que los repos son públicos y en la documentación de GitHub que los *runners* estándar no gastan minutos en repos públicos, antes de responder sobre el costo del CI. Revisó el enunciado antes de ofrecer composición como alternativa en D-36: el §3.3 pide Template Method "en una clase abstracta", así que esa alternativa no sirve |

### IA-22 · Paso 6: generador, 25 niveles candidatos y estrategia de pruebas — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con búsqueda web |
| Prompt | Literal: "D57 vamos con la recomendacion / D53 D / D56 C, pero esos dobles los escribes tu? / D60 A / D36 B"; y la respuesta "Recomendación" a la pregunta sobre D-28 |
| Resultado | D-28, D-36, D-53, D-56 y D-60 cerradas. `levelgen.py` (generador como herramienta de autor) y `levelcheck.py` (verificador). 25 niveles candidatos en `assets/levels/` con catálogo en `docs/levels/`. Estrategia de pruebas en los dos repos. E-COM-2, E-COM-3, E-HF-1, E-HF-4 y E-HF-NIVEL corregidos. D-61 y P-14 nuevas; R-05 para que el equipo revise los niveles |
| Modificaciones del equipo | Los niveles son **candidatos**: el equipo debe jugarlos, ajustarlos y aprobarlos (R-05), y el profesor debe confirmar que cuentan como "diseñados manualmente" (P-14). @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) Comparar los ejemplos con niveles reales mostró que dos ejemplos ya "verificados" eran imposibles: el script solo comprobaba el orden de los intentos, no que las estrellas fueran coherentes con los umbrales. Se agregó esa comprobación. (2) El verificador de niveles pasó a la primera, así que se probó con 5 roturas a propósito, y las detectó todas. (3) El catálogo y el informe del generador se sacaron de `assets/` porque todo lo que está ahí entra al APK. (4) Al revisar la sincronización apareció un hueco del Paso 5: la API debe conocer los niveles incluidos para revisar la plausibilidad (D-61) |

### IA-23 · Paso 7: revisión del diseño inicial y propuestas del plan — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "P14 Si / R05 lo hacemos cuando tengamos el juego implementado en la apk / D61 Hagamos eso / Sigamos al siguiente paso sabiendo que somos 3 personas en el desarrollo, tambien uno de lo integrante ya hizo un diseño inicial." (con el PDF del diseño adjunto) |
| Resultado | P-14 respondida, R-05 aplazada y D-61 cerrada (copia de los niveles en el *seed* de la API). Revisión de las 59 pantallas del diseño contra las reglas (`docs/design/REVISION-DISENO.md`): qué cumple y 16 diferencias con propuesta. Propuestas D-62 a D-66 para el plan |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA leyó el texto de todas las páginas y miró las más representativas antes de opinar. Separó lo que el diseño hace bien de lo que contradice reglas ya decididas, y dejó cada cambio como propuesta para quien diseñó, sin cambiar el diseño ni las reglas por su cuenta. Encontró también un hueco en las reglas (RN-HL-71 no dice si salir guarda el récord, mientras que Merge sí lo dice) |

### IA-24 · Paso 7: estimación, Definition of Done y tablero — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con búsqueda web |
| Prompt | Literal: "Es una propuesta de diseño para que vallamos visualizando el juego, pero se puede cambiar para acoplar lo definido. / D62 me parece bien, pero cuanto trabajo seria en realidad en horas, mas o menos / D-63 que la base jugable tenga 1 variante / D64 - si cumple con el enunciado y lo que deberia ser un definitions of done / D65 Como es ese tablero? / D66 Ok / D26 Me parece bien / Ya estan los colaboradores en el repositorio / https://github.com/dicpc ella hizo el diseño" |
| Resultado | D-26, D-64 y D-66 cerradas; el PDF del diseño en `docs/design/`; RN-HL-71 precisada; NAV-05 y RF-08 a *Should*; G-01 marcada como hecha. Estimación de horas por área en D-62; D-63 con una sola variante en M1; maqueta del tablero de GitHub Projects mostrada en el chat |
| Modificaciones del equipo | El usuario pidió una sola variante en la base jugable (D-63). @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA verificó que el enunciado no define una Definition of Done y la alineó con la definición del Scrum Guide 2020. Intentó comprobar los colaboradores y la cuenta @dicpc, pero el proxy de la sesión solo permite rutas del repo; lo dijo en vez de darlo por comprobado. La estimación de horas es una aproximación y se recalibra al cerrar M1 |

### IA-25 · Paso 7: Issues, milestones y plan de entrega — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` sobre los dos repos |
| Prompt | Literal: "D-62 me parece bien / D63 Ok / D65 me parece bien"; y las respuestas "Yo puedo tomar el backend y devops, pero toma en cuenta que calquiera de nosotros puede ayudar con lo de otra seccion" y "https://github.com/DavidCR20" |
| Resultado | D-62, D-63 y D-65 cerradas. 16 etiquetas y 4 milestones en cada repo; 86 Issues creados desde `04-HISTORIAS.md` y `PENDIENTES.md`, con responsables, estimación y Definition of Done; historias compartidas enlazadas. Plantillas de Issue y `CODEOWNERS` en los dos repos. `docs/plan/PLAN-ENTREGA.md`. Niveles movidos a `app/assets/levels/` |
| Modificaciones del equipo | El usuario aclaró que cualquiera puede ayudar en otra área; quedó en D-62, en el plan y en cada Issue. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) La IA probó primero en modo de prueba (cuántos Issues, horas por persona y por milestone) y, al ver que M1 tenía 132 h, lo aligeró antes de crear nada. (2) La primera corrida creó solo los Issues de Daniel: GitHub rechaza asignar a quien no aceptó la invitación, y el script buscaba el error en la salida equivocada. Se corrigió consultando antes quién es asignable; la segunda corrida saltó los ya creados, sin duplicados. (3) Al escribir `CODEOWNERS` se vio que los niveles estaban en la raíz y no en `app/assets/`, donde los busca la app |

### IA-26 · Tablero de GitHub Projects (T-02) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con el navegador integrado de la app de escritorio (sesión de GitHub iniciada por el dueño) |
| Prompt | Literal: "ya estoy en la aplicacion de claude ahora que hago para que tu puedas hacerlo y si despues uso mi laptop no habria probremas?" y "intentalo de nuevo, no estaba en la pc"; luego eligió "Agregar Backlog" y los cuatro cambios propuestos (vincular `hexablock-api`, campo Estimación (h), vista Tabla, acceso del equipo) |
| Resultado | Tablero [HexaBlock Suite](https://github.com/users/DanielHaro28/projects/1) completado: columna Backlog por defecto, 46 Issues de M2, M3 y sin milestone en Backlog, campo Estimación (h) con las horas de los 86 Issues (403 h), vistas Tablero y Tabla, proyecto vinculado a los dos repos, @dicpc y @DavidCR20 con escritura. Las plantillas de Issue agregan los Issues nuevos al proyecto (`projects:`) |
| Modificaciones del equipo | El dueño ya había creado el proyecto, las columnas, los workflows y agregado los 86 Issues; la IA revisó eso antes de tocar nada y preguntó por la diferencia con D-65 (faltaba Backlog). @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) El dueño inició sesión en GitHub él mismo; la IA no escribió credenciales. (2) Las horas no se cargaron a mano celda por celda: se usó el mismo pedido que hace la página al editar una celda y se comprobó al final que los 86 valores y los 46 estados coincidían con `issues_created.json`. (3) La IA afirmó primero que el plan solo permitía un filtro de auto-add y lo suplió con `projects:` en las plantillas; al revisar la documentación de GitHub vio que la cuenta Pro permite 5, y agregó el workflow de `hexablock-api` |

### IA-27 · Revisión de organización y seguridad de los documentos — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` y búsquedas en los dos repos |
| Prompt | Literal: "Ok vamos a revisar todos los documentos de los Repos y vamos a ordenar sus contenidos, ponemos donde va cada cosa, que documento esta de adicional cuando podria ir en otro, tambien revisemos en cuanto a seguridad que documentos deberian estar en el repo y cuales no y sus contenidos en cuanto a seguridad." |
| Resultado | Inventario de los dos repos contra lo que el enunciado fija (§3.1, §4, §6.1, §7.2, §8). Búsqueda de secretos, correos, IP, identificadores de AWS y datos personales: no se encontró nada; los metadatos del PDF del diseño están limpios. Nueve decisiones abiertas (D-67 a D-75) con recomendación. Arreglos que no necesitan decisión: `.gitignore` con patrones de secretos en los dos repos, saldo de créditos de AWS quitado de `CONTEXTO-CONVERSACION.md`, fechas y revisiones viejas en `PENDIENTES.md` |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA buscó en los repos con patrones (correos, IP, claves, `arn:aws`, nombres) en vez de leer todo a ojo, y comprobó con el enunciado qué ubicaciones son obligatorias antes de proponer mover algo. Encontró que sus propios scripts de verificación no están en ningún repo (D-72) |

### IA-28 · Reorganización de los documentos (D-02, D-67 a D-75) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` y el navegador integrado de la app de escritorio |
| Prompt | Literal: "Lo del problema, si ya esta registrado en el issue que lo tiene que reemplazar perfecto. de las decisiones acepto todas tus recomendaciones" |
| Resultado | D-02 y D-67 a D-75 cerradas. Las tablas de decisiones de los ARQ pasaron a apuntar a `DECISIONES.md`, que suma las `ARQ-A-*` y `ARQ-B-06`. `ARQ-02-MOTOR.md` empieza con el diseño final en una página y las opciones van en el Anexo A. Se borró ARQ-01-APP §10. `PENDIENTES.md` quedó con D-03, D-20, ARQ-S-02 y ARQ-S-03; las tareas pasaron a Issues (G-01 nuevo, app #83; F-01 a F-10 en T-07) y la hoja de ruta, a `PLAN-ENTREGA.md` §6. Scripts de revisión en `tools/docs-check/` con un workflow `docs-check` en los dos repos. `tools/planning/` para asignar los Issues pendientes. SEC-MOB-07 y el environment `release` en SECURITY-BASELINE; `SECURITY.md` en los dos repos. R-03 ahora incluye cambiar la plantilla del `.gitignore` |
| Modificaciones del equipo | El usuario aceptó todas las recomendaciones. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) Al quitar las tablas de los ARQ, sus IDs (`ARQ-S-*`, `ARQ-A-*`, `ARQ-B-*`) quedaban sin definir; se dejó una tabla corta de "ID → dónde está ahora" y el verificador lo comprueba. (2) ARQ-S-02 y ARQ-S-03 seguían como propuestas: en vez de darlas por cerradas, se pasaron a `PENDIENTES.md` para que el equipo las confirme. (3) El verificador de IDs viejo tomaba el final de `IA-05` como si fuera una tarea `A-*`; se corrigió antes de ponerlo en CI y se probó con roturas a propósito. (4) No se pudo activar *Private vulnerability reporting* desde la sesión (la API respondió 403); lo activa el dueño (G-05) |

### IA-29 · Confirmación de ARQ-S-02 y ARQ-S-03 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "2. confirmalas" |
| Resultado | ARQ-S-02 (el servidor no ejecuta reglas de juego) y ARQ-S-03 (consolidación en Dart y TypeScript con ejemplos compartidos) pasan de `PENDIENTES.md` a `DECISIONES.md` en los dos repos; ARQ-00 §6 apunta allí |
| Modificaciones del equipo | Las confirmó el usuario |
| Lecciones | Ninguna nueva: el contrato ya las daba por hechas, solo faltaba registrarlas |

### IA-30 · Diagramas de clases en varias imágenes (D-76) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai |
| Prompt | Literal: "el puml se ve mal, se exporta mal por que es muy grande, aparte tiene que ser un diseño asi, no le prestes atencion a los colores" (con la imagen de un diagrama de ejemplo: cajas de tres partes, «interface», flecha punteada para implementar y sólida para usar), "Entiendo la 1 seria la mejor opcion, pero como haria la comunicacion entre capas? si van a estar en 4 diagramas?" y "hazlo" |
| Resultado | La app pasa de un diagrama de 122 clases a 4 (general de 28, motor de 41, variantes de 37, aplicación y adaptadores de 38); la API, de uno de 68 a 2 (general de 32, dominio y casos de uso de 43). El general muestra las 4 capas y sus interfaces; en los de detalle, las interfaces del borde aparecen solo con su nombre («motor», «puerto»). D-76 en `DECISIONES.md`; R-04 actualizada |
| Modificaciones del equipo | El usuario eligió la opción de un general más diagramas de detalle y el estilo del ejemplo. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) PlantUML recorta las imágenes de más de 4096 px, por eso el diagrama grande se exportaba cortado. (2) En la sesión no hay PlantUML: la IA no pudo dibujar los `.puml`. Revisó con un script que cada clase de una relación esté declarada y que las llaves cierren, y usó solo construcciones que ya funcionaban en el diagrama anterior; el dibujo lo valida el equipo al exportar (R-04) |

### IA-31 · Nuevo reparto de responsabilidades (D-77) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "Ok vamos a cambiar responsabilidades, yo me voy a encargar de todo el motor y despliegue, la API y frontend para los demas, pero no asignes nada a ellos, lo voy a discutir quien quiere hacer que, pero yo voy a hablar con ellos, solo asigname todo lo del despliegue y motor a mi"; después eligió "Motor y topologías" y quitarse los Issues de API y frontend |
| Resultado | D-77 cerrada y D-78 abierta. @DanielHaro28 asignado a TEC-01, TEC-02, TEC-06, TEC-07, TEC-08 y T-03 (además del despliegue, que ya tenía); quitado de los 17 Issues de API, frontend y Hexa Merge. Los Issues de los demás dicen "por definir" y no se asignaron a nadie; `tools/planning/issues_created.json` ya no los asigna. `PLAN-ENTREGA.md` §1 y §5 y `CODEOWNERS` actualizados |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | La IA preguntó qué entraba en "todo el motor" antes de reasignar, porque la etiqueta `area:engine` también incluía casos de uso y progreso de la app. Vio que el script de G-01 habría vuelto a asignar el reparto viejo, y lo corrigió |

### IA-32 · Solo Claude Code (D-87) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "vi que mencionan cline, no lo voy a utilizar solo claude code" |
| Resultado | D-87: Cline sale de ADR-001 §2.6 (rev. 2.0), de SECURITY §6 (SEC-AGT-05, §6.1 y §6.2), de las plantillas de PR y de la tabla de herramientas de `AI_USAGE.md` |
| Modificaciones del equipo | Lo decidió el usuario |
| Lecciones | La IA buscó en los dos repos todas las menciones antes de cambiar nada, para que los documentos compartidos quedaran iguales |

### IA-33 · Paso 8: configuración de Claude Code (D-79 a D-86) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` y la documentación oficial de Claude Code (memory, permissions, hooks, sub-agents, skills, sandboxing) |
| Prompt | Literal: "Empieza el paso 8, aqui yo no tengo muchos conocimientos del claude.md asi que me vas a tener que explica rtodo"; luego "D-79 A / D80 A / D81 A / D82 A / D83 A / D84 recomiendame skill para este proyecto / D85 A si no gasta tantos tokens / D86 A, que es un MCP y cual funcionaria en este proyecto" y "D85 OK / D84 me gustan esos skills y skills creados por la comunidad? / D86 B" |
| Resultado | En los dos repos: `CLAUDE.md`, `.claude/rules/`, `.claude/settings.json`, hooks en Node (`protect-files`, `guard-git`, `format-file`), subagentes `architecture-reviewer` y `security-reviewer`, y skills (`/implement-story`, `/ai-usage`, `/paired-change`; en la app también `/rule-change` y `/new-variant`). En la app, `.mcp.json` con el servidor MCP de Dart y Flutter. `docs/ai/APPROVED-TOOLS.md` (compartido, A-04). SECURITY §6.1 y §6.2 y ADR-001 §2.6 apuntan a la configuración real. Se borraron `CONTEXTO-CONVERSACION.md` y `PROMPT-NUEVA-CONVERSACION.md` (D-70). D-88 (skills de terceros) queda abierta |
| Modificaciones del equipo | El usuario aceptó las recomendaciones y pidió la explicación de cada pieza; eligió el MCP de Dart y Flutter después de ver los candidatos. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) La IA revisó la documentación actual antes de escribir: descubrió que el *sandbox* no funciona en Windows nativo y que las reglas sobre comandos se pueden eludir, y lo dejó escrito en SECURITY §6.1. (2) Recomendó primero "ningún MCP" sin haber mirado los candidatos; al revisarlos cambió la recomendación y lo dijo. (3) Los hooks se probaron con entradas simuladas (rutas de Windows, `.env.example`, `push` a `main`) antes de subirlos; dentro de Claude Code los prueba el equipo al instalarlo. (4) Al revisar la instalación en Windows vio que Claude Code puede usar PowerShell en lugar de Bash, y agregó las reglas gemelas `PowerShell(...)` y el mismo hook de git |

### IA-34 · Cierre de D-88 (skills de terceros) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "D88 A" |
| Resultado | D-88 cerrada: solo skills oficiales de Flutter y Dart, revisadas una por una y copiadas en una versión fija. `docs/ai/APPROVED-TOOLS.md` (compartido) explica el procedimiento; T-03 tiene la tarea de revisarlas |
| Modificaciones del equipo | Lo decidió el usuario |
| Lecciones | Ninguna nueva |

### IA-35 · Cierre de D-03; D-20 para TEC-07 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "D03 A / D20 Recomendacion / M0 vamos a eso" |
| Resultado | D-03 cerrada (409 `email-taken`, riesgo aceptado y mitigado); SECURITY §3, API-01, REVISION-DISENO y la trazabilidad de la API actualizadas. D-20 sigue abierta con fecha "al empezar TEC-07" |
| Modificaciones del equipo | Lo decidió el usuario |
| Lecciones | Ninguna nueva |

### IA-37 · T-03: esqueleto del workspace y skills oficiales — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "D03 A / D20 Recomendacion / M0 vamos a eso" |
| Resultado | En este repo solo cambia la copia de APPROVED-TOOLS: 8 skills oficiales aprobadas para la app y 17 descartadas con su motivo (D-88). El esqueleto está en `hexablock-app` |
| Modificaciones del equipo | Lo revisa el equipo en el PR |
| Lecciones | Ninguna nueva |

### IA-39 · R-01 y D-89: versiones exactas y Prisma ORM 7 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 20-11-2026 |
| Herramienta | Claude Opus 5.5 (`claude-opus-5-5`) en claude.ai, con `gh` |
| Prompt | Literal: "Prisma 7.10" (respuesta a la decisión sobre Prisma 7 u 8 que propuso Claude) |
| Resultado | D-89 cerrada (Prisma ORM 7, 7.10.1) en los dos registros y en ADR-001 §2.2 (rev. 2.1). Tablas de versiones exactas en los dos README: Flutter 3.50.0 y Dart 3.14.0 (vistas en el CI), Node 26 LTS, NestJS 12.5.0, Prisma 7.10.1 y PostgreSQL 18.7 (buscadas en la web el 20-11) |
| Modificaciones del equipo | Lo decidió el usuario |
| Lecciones | Ninguna nueva |

### IA-49 · Plan del setup de AWS y región `us-east-2` (D-108) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 22-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`); un subagente para leer la documentación de AWS |
| Prompt | Literal: "Voy a hacer el setup de AWS hazme el plan y que tengo que hacer paso a paso". Después, capturas de la consola ("estoy usando el new experience de AWS"), la región asignada y "acepto la recomendacion" |
| Resultado | Plan paso a paso de W-01 a W-06, TEC-10 y A-02, a partir de ADR-001 §2.3, SECURITY-BASELINE y los Issues. Rama `docs/aws-region` en los dos repos: D-108 en los dos `DECISIONES.md`, ADR-001 §2.3 (rev. 2.2) y el título de W-03 en `PLAN-ENTREGA.md` |
| Modificaciones del equipo | El usuario aceptó la opción recomendada: usar la región asignada, sin activar las *advanced features* |
| Lecciones | (1) El primer plan suponía la consola clásica (elegir `us-east-1`, usuario root y usuarios IAM). La experiencia nueva de AWS asigna la región y usa AWS Builder ID. Se detectó por la captura del usuario y se verificó en la documentación de AWS. (2) El agente no ejecuta `aws` ni `ssh` y no recibe claves (SEC-AGT-03), así que los pasos en la consola los hace una persona. (3) DuckDNS apunta el subdominio nuevo a la IP de quien lo crea, y hay que cambiarla mientras no exista la instancia |

### IA-52 · Instancia EC2 lanzada y endurecida, y sus decisiones (W-01 a W-06, D-117 a D-122) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 23-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "que me quedan de mi issue de AWS?". Después: "W-01 esta listo, W-03 que tengo que hacer por que ya tengo el dominio de duckdns pero no el IP todavia", "no pienso pagar mas dinero por el proyecto", "vamos a usar la IP elastica no quiero estar cambiando lo del dns", "nunca e lanzado una EC2 [...] tienes que explicarme paso a paso", "vamos a hacer W04", "subir esa clave ahi no es malo?" y "agrega esas 2 cosas y sigamos con W06 paso a paso". El usuario envió capturas de la consola de AWS, de GitHub y de las terminales en cada paso |
| Resultado | Guía paso a paso, revisando cada captura, para lanzar la `t3.small` (`i-0b8ac57d2e03c2f4a`, Ubuntu 24.04, 20 GiB gp3, IMDSv2, sin rol IAM, créditos `standard`) con la IP elástica `16.59.192.154` y `hexablock.duckdns.org`; endurecer SSH (`PermitRootLogin no`, solo clave) y verificar `unattended-upgrades` por EC2 Instance Connect; y crear el Environment `production` con `EC2_HOST` y `EC2_SSH_KEY`. Issues cerrados con su resumen: W-01 a W-04 y W-06 (api #19 a #22 y #24). Casilla de @DanielHaro28 en A-02 (app #74). Notas en TEC-10 (api #16) y W-05 (api #23). Rama `docs/ec2-launch-decisions` en los dos repos: D-117 a D-120 en los dos `DECISIONES.md`, y D-121 y D-122 abiertas en `PENDIENTES.md` |
| Modificaciones del equipo | Claude recomendó primero una IP elástica y después la automática, cuando el usuario dijo que no quería gastar más. El usuario eligió la elástica para no tener que actualizar DuckDNS (D-117). El usuario preguntó si subir la clave a GitHub era un riesgo; aceptó la explicación y pidió registrar las dos mitigaciones propuestas (D-121 y D-122). Aceptó las recomendaciones de D-118 y D-119. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) Varios valores por defecto de la consola contradecían el ADR o SEC-WEB-01: Ubuntu 26.04, disco de 8 GiB, créditos `Unlimited` ("Additional charges apply") y un Security Group sin HTTP ni HTTPS. Se detectaron porque el usuario mandó una captura antes de cada clic importante. (2) Claude anticipó que `sshd -T` mostraría el `AuthorizedKeysCommand` de EC2 Instance Connect, pero mostró `none`, porque Instance Connect pasa esa opción al arrancar el servicio. Abrir una segunda sesión de Instance Connect antes de cerrar la primera confirmó que no se había perdido el acceso. (3) El agente nunca vio la clave: las reglas le impiden leer `*.pem` y ejecutar `ssh` y `aws`. El usuario la copió del archivo a GitHub, la borró y comprobó que no quedaran copias ni `~/.aws`. Claude verificó con la API de GitHub solo los nombres de los secretos. (4) La API de GitHub mostró que el Environment quedó como `Production`; los nombres de Environment no distinguen mayúsculas, así que funciona igual. (5) `/ai-usage` solo lo puede invocar el usuario |

### IA-53 · Orden de los Issues pendientes, Dependabot, workflows de forks y CI obligatorio (G-03, G-06, G-10) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 23-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "Ok ya estoy listo para los Issue que me quedan, hazme un lista de cuales son". Después: "Ok perfecto, ahora dime en que orden deberiamos hacerlo" y "Cerremos primero la rama actual, G1 ya esta listo, y vamos con la Fase 1." |
| Resultado | Lista de los 26 Issues abiertos del usuario en los dos repos y un orden en cuatro fases según los milestones y sus dependencias (G-10 después de TEC-04, TEC-02 después de las 4 variantes, R-05 después del APK firmado). Rama `docs/ec2-launch-decisions`: PR app #109 y api #43 con el CI en verde, a la espera de la revisión de otra área (D-62); el cambio de `clases-motor.puml` se guardó en un *stash* para R-04 (#23). G-06 (#18): la aprobación de workflows de forks pasó de "primeros contribuidores" a "todos los colaboradores externos" en los dos repos, como pide SECURITY-BASELINE §7. G-03 (#16): secret scanning y push protection ya estaban activos; se activaron las alertas y las actualizaciones de seguridad de Dependabot en los dos repos, y la rama `ci/dependabot-version-updates` agrega `.github/dependabot.yml` (app: `pub` en la raíz del workspace, `npm` para las herramientas de commits (G-07) y `github-actions`; api: `npm`, `docker` y `github-actions`), con prefijos de commit que pasan el chequeo de título Conventional Commits. G-10 (#20): el ruleset `protect-main` exige ahora, con la rama actualizada, `pr-title`, `flutter`, `apk` y `docs` en la app, y `docs` en la api (lint, pruebas y contrato se agregan con TEC-04, api #14). Además se dejó solo *squash*, como pide SECURITY-BASELINE §7: el ruleset también permitía *merge* y *rebase*. TEC-04 de la app (#12): solo le faltan la validación de commits (G-07) y el environment `release` con el keystore, que crea una persona (SEC-MOB-07, T-06) |
| Modificaciones del equipo | @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) SECURITY-BASELINE §7 pide aprobación para todos los colaboradores externos, pero los repos tenían el valor por defecto de GitHub (solo primeros contribuidores); se vio al consultar la API, no en la interfaz. (2) Los títulos por defecto de Dependabot ("Bump x from a to b") no pasan el job `pr-title`; por eso `commit-message.prefix`. (3) En `hexablock-api` aún no hay `package.json` ni `Dockerfile` (T-04, api #41), así que Dependabot marcará error en `npm` y `docker` hasta que se integre. (4) El modo automático bloqueó cerrar G-01 (#83) desde la terminal; lo cierra el usuario. (5) El ruleset decía permitir los tres métodos de integración aunque el equipo había acordado solo *squash*; se vio al leer el ruleset por la API antes de agregarle los checks |

### IA-56 · Skills de revisión de código y aprobación de `skill-creator` (D-126) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 23-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Paráfrasis fiel: el usuario preguntó si se podía hacer una skill de revisión de código después de implementar y otra que revise los PR, que hicieran su trabajo lo mejor posible, y pidió opciones. Después pidió revisar que el código no tuviera castings, valores fijos ni dependencia de una geometría particular, y también todo el código implementado hasta ese momento. Preguntó si había un plugin para hacer skills, y pidió: "registra la P-xx con la opción A". Por último: "por que en pendiente? si es una desicion y haz el commit mas PR" |
| Resultado | Cuatro opciones para las skills de revisión (ligera, coordinada con verificación, sobre `/code-review`, en el CI), con la coordinada como recomendada. Qué cubren hoy `analysis_options.yaml` y `tool/check_architecture.dart` y qué falta para castings, valores fijos y geometría. Dos opciones para `skill-creator`. D-126 cerrada en `DECISIONES.md` de los dos repos y la sección "Ayudas para crear skills" en `docs/ai/APPROVED-TOOLS.md` (compartido), en dos PR enlazados. Revisión de las skills existentes con los criterios de `skill-creator` y lista ordenada de 15 skills y agentes, con D-127 cerrada y D-128 (horas en el tablero) abierta. Las skills todavía no se escriben |
| Modificaciones del equipo | El usuario eligió la opción A y cerró la decisión directamente, sin dejarla abierta en `PENDIENTES.md`. Confirmó las recomendaciones de D-127 y corrigió el lugar de los casos de prueba (en el repo y no fuera, como decía la primera versión de D-126) |
| Lecciones | (1) Claude llamó `P-xx` a la decisión, pero en este proyecto `P-*` son las preguntas al profesor; se registró como `D-126`. (2) Claude la dejó abierta en `PENDIENTES.md` aunque el usuario ya la había decidido; el usuario lo corrigió y se pasó a `DECISIONES.md`. (3) La rama de TEC-01, que todavía no se integra, ya usa la decisión y la entrada de este archivo que siguen a las de `main`: para no reutilizar IDs se revisaron todas las ramas de los dos repos, no solo `main`. (4) Una búsqueda rápida de `is` en el motor encontró 9 casos, todos dentro de `operator ==`: una regla que solo busque el patrón daría falsos positivos, y por eso la propuesta combina la herramienta con un revisor que tenga criterio |

### IA-57 · `/ai-usage` sin IDs repetidos: `next_id.py` y evaluaciones con `skill-creator` — compartido

| Campo | Contenido |
|---|---|
| Fecha | 23-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Paráfrasis fiel: el usuario pidió revisar las skills existentes y las que quería crear "usando la nueva skill" (`skill-creator`), y que las reglas de los documentos guiaran qué agregar. Confirmó la lista ordenada de skills con "ok, confirmo los supuestos, empieza con el 1"; después de ver los resultados pidió "aplica las correcciones" y "sigamos" |
| Resultado | `tools/docs-check/next_id.py`, que da el siguiente ID libre revisando todas las ramas locales y remotas de los dos repos y los archivos sin commit (solo Markdown fuera de `.claude/`), con 13 pruebas. `/ai-usage` reescrita en los dos repos: usa el script, corre `check_ids.py` antes del commit, no cita IDs de ramas sin integrar, agrega las fuentes de §5, lista los `⚠️` pendientes, solo cambia `AI_USAGE.md` y pone el Issue en vez del PR. Tres casos de prueba en `.claude/skills/ai-usage/evals/` con un generador de repos de juguete. Dos iteraciones de evaluación: la skill nueva pasó 18 de 18 y 20 de 20; la anterior, en un repo sin el script, 14 de 18 y 19 de 20. Sin Issue: es la primera tarea de la lista de skills acordada el 23-11 |
| Modificaciones del equipo | El usuario confirmó las recomendaciones del plan, eligió escribir los casos de prueba uno por uno con confirmación cuando el sistema de permisos rechazó crearlos con un script, y aprobó las tres correcciones de la primera iteración. @DanielHaro28 revisó las pruebas escritas por la IA y las aprobó sin cambios (D-59, registrado el 04-12) |
| Lecciones | (1) Las primeras corridas de la skill anterior usaron `next_id.py` porque el repo de juguete ya lo tenía: la línea base no era justa y se repitió sin el script. (2) Sin el script, la skill anterior eligió un ID repetido en una corrida y acertó en la otra: con una corrida por caso, la diferencia apenas se ve en el promedio. (3) En la primera iteración la skill nueva editó código (`shuffle.dart`) porque leyó una frase como una orden, y dejó pendiente el número de PR en las tres corridas; se corrigió y la segunda iteración lo confirmó. (4) El propio script contaba como usados los IDs de ejemplo: primero uno en su comentario y después otro en la nueva `SKILL.md`; ahora solo cuenta Markdown fuera de `.claude/`. (5) El calificador castigaba dos veces el mismo ID equivocado; se corrigió antes de comparar |

### IA-59 · Lista de skills reducida, revisor de arquitectura ampliado y ensayo de la defensa (D-129, T-08) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 23-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "vale la pena seguir haciendo estos skills ya se me fue el limite de laconversacion haciendo 2". Después: "Ok hagamos lo que ya esta esos que valen la pena y los demas en una lista si queda tiempo" |
| Resultado | D-129 (precisa el orden de D-127): solo se hacen las skills que valen la pena para la entrega. `architecture-reviewer` revisa también castings, suposiciones de una geometría particular y valores fijos (lo que se quería de un `genericity-reviewer`). Skill nueva `/defense-rehearsal`: un cambio de regla con tiempo medido en un *worktree* desechable y preguntas de diseño comparadas con los documentos. El resto de la lista quedó en T-08 (#116). D-130 abierta: `EXTENSIBILITY.md` promete menos cambios de los reales para una 5ª variante. `CLAUDE.md` lista la skill nueva |
| Modificaciones del equipo | El usuario decidió reducir la lista y dejar el resto para si sobra tiempo. @DanielHaro28 revisó el resultado y lo aprobó sin más cambios que las decisiones registradas (registrado el 04-12) |
| Lecciones | (1) Evaluar cada skill con línea base y dos iteraciones consumió la mayor parte de la conversación: las evaluaciones convienen cuando corrigen un error que ya pasó, como el ID repetido de `/ai-usage`. (2) Varias de las skills planeadas ya las cubren herramientas existentes (`/code-review` de Claude Code y los dos revisores del proyecto) |

### IA-63 · División de historias grandes en PR apilados (D-137) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "Pregunta relaciona Es normal meter tantos commits en un solo PR o seria mejor hacer varios PR con menos commits ya que estoy viendo que son muchos cambios no?". Después: "agregaa la propuesta a desiciones con la desicion que se divide PR apilados con subtareas del issue" |
| Resultado | D-137 en `docs/DECISIONES.md` de los dos repos, con el mismo texto: una historia o tarea de más de unas 8 h, o de más de unas 600 líneas previstas, lleva subtareas en su Issue y cada una va en su propio PR, apilado sobre el anterior; cómo se rebasa e integra cada uno, y que solo el último cierra el Issue. Sin Issue (una decisión del flujo de trabajo) |
| Modificaciones del equipo | Claude explicó que la cantidad de commits no era el problema (se integra con *squash*), sino el tamaño del PR de TEC-11 (unas 3.000 líneas), y propuso dividir las historias grandes en PR apilados. El usuario la tomó como decisión cerrada y eligió que las partes sean subtareas del mismo Issue en lugar de Issues nuevos. Los umbrales de 8 h y 600 líneas son la propuesta de Claude, aceptada sin cambios |
| Lecciones | (1) La regla "un Issue por PR" ataba el tamaño de un PR al de su Issue; el problema apareció recién con el primer PR grande (#123). (2) La línea de CLAUDE.md que dice "Un Issue por PR" queda desactualizada hasta que se cambie; es configuración del agente (SEC-AGT-05) y no se tocó sin el visto bueno del usuario |

### IA-64 · Regla de PR apilados en CLAUDE.md y arreglo de docs-check (D-137) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "sí, arregla el script y abre los PR"; después: "Hazlo en uno aparte, y haz mergue si puedes de los 2 que creaste" y "Acuerdate de no borrar ramas." |
| Resultado | (1) `tools/docs-check/check_ids.py` y `check_tables.py` se saltan `node_modules/`; iba en los PR de D-137 (app #124 y api #50), que se integraron con *squash* cuando el CI pasó, sin borrar las ramas. (2) En una rama aparte, `CLAUDE.md` de los dos repos: la regla "Un Issue por PR" ahora dice que un PR nunca mezcla dos Issues, y una línea nueva remite a D-137 (umbral de 8 h o 600 líneas, subtareas en el Issue, PR apilados, `Refs #n` y solo el último cierra el Issue). Sin Issue (aplica una decisión) |
| Modificaciones del equipo | El usuario pidió el cambio de `CLAUDE.md` en un PR aparte del de D-137, como propuso Claude por ser configuración del agente (SEC-AGT-05), pidió integrar los dos PR de D-137 y recordó no borrar ramas. El usuario avisó al equipo del cambio de `CLAUDE.md` antes de integrarlo (SEC-AGT-05) |
| Lecciones | (1) `check_ids.py` recorría cualquier `.md` salvo `.git`, así que una instalación local de npm en `hexablock-api` metía los README de los paquetes y marcaba como no definidos textos de esos README con forma de ID; en el CI no pasaba porque ahí no hay `node_modules`. `check_tables.py` tenía el mismo hueco y pasaba de casualidad. (2) Un PR que cita una decisión tiene que salir de `main` después de que esa decisión se integre: si no, `check_ids.py` la marca como no definida. Por eso el cambio de `CLAUDE.md` esperó a #124 y #50. (3) En la API, el CI de un PR solo de documentos corre únicamente el job `docs` |

### IA-65 · Cierre del reparto del equipo (D-78) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "Merge David y fit dicpc y dejame sort, progreso y caoss de uso dejamelos a mi por ahora. Lo del lado de APP de la cuenta en es la APP? R02 dejamelo a mi T08 a mi"; después: "Damelos a mi los de API, y estaria todo asignado" |
| Resultado | D-78 cerrada en `docs/DECISIONES.md` de los dos repos y quitada de `docs/PENDIENTES.md`. Hexa Merge (HM-01 a HM-05) para @DavidCR20; Hexa Fit (HF-01 a HF-06) para @dicpc; Hexa Sort (HS-01 a HS-05), el progreso (PRG-03, PRG-04), los casos de uso (TEC-03, API-05, API-06, API-08, LVL-01), la parte de la app de la cuenta (API-03, API-07), R-02 y T-08 para @DanielHaro28. En GitHub se asignaron los 27 Issues y se cambió su línea "Responsable"; no queda ningún Issue abierto sin responsable en los dos repos. `PLAN-ENTREGA.md` (tabla del equipo y responsable de cada Issue), `.github/CODEOWNERS` (una línea por carpeta de variante; casos de uso y persistencia para @DanielHaro28) y `tools/planning/issues_created.json` siguen el mismo reparto. Sin Issue (una decisión del equipo) |
| Modificaciones del equipo | El usuario decidió el reparto. Preguntó si la cuenta era de la app; Claude explicó que API-03 tiene su mitad del servidor (de @DavidCR20) y API-07 es solo de la app, y propuso API-03 para el usuario y API-07 para @dicpc; el usuario se quedó con los dos. Claude agregó a `CODEOWNERS` las carpetas de cada variante y pasó a @DanielHaro28 la persistencia del progreso, que tenía @DavidCR20 desde D-62 |
| Lecciones | (1) `issues_created.json` estaba desactualizado: Hexa Lines figuraba sin responsable aunque en GitHub estaba asignado desde el 22-11, y T-08 no estaba en el archivo y tampoco tenía responsable en GitHub, aunque el plan lo nombraba. (2) `assign_pending.py` recorre los 87 Issues y no terminó en 5 minutos con la API lenta; se asignaron directamente solo los que cambiaban. (3) Un corte de conexión hizo que el script que editaba los cuerpos leyera un cuerpo vacío y lo escribiera así en #52 (HM-04); se detectó al verificar los 26 Issues después de editarlos y se restauró desde el historial de ediciones de GitHub. Un script que reescribe datos remotos tiene que negarse a escribir si lo que leyó no tiene la forma esperada |

### IA-68 · Merge de `main` en vez de rebase en los PR apilados (precisión de D-137) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: "Mergea el #127 y haz el rebase del #128"; ante el bloqueo del *force push*, eligió "Merge de main" entre las opciones; después: "sí, haz el paired-change de D-137" |
| Resultado | Se integró app #127 (la primera parte de HL-02) con *squash* y sin borrar la rama. El rebase de app #128 no se pudo subir: el *hook* de git bloquea el *force push* (SEC-AGT-02). Claude integró `main` en la rama de #128 con un merge (sus dos conflictos venían del *squash* de #127; se tomó la versión de la rama y se comprobó que el árbol no cambiaba), la subió sin *force* y cambió su base a `main`. Después, D-137 en `docs/DECISIONES.md` de los dos repos, con el mismo texto: la rama del siguiente PR apilado integra `main` con un merge en lugar de rebasarse, con el motivo y qué hacer ante un conflicto con el *squash* anterior. Sin Issue (precisa una decisión cerrada) |
| Modificaciones del equipo | El usuario eligió el merge de `main` entre las tres opciones de Claude (merge, rama y PR nuevos, o que el usuario hiciera el *force push* a mano) y pidió precisar D-137 en los dos repos. Claude lo escribió como precisión de D-137 y no como una decisión nueva, para no reabrirla |
| Lecciones | (1) D-137 se escribió (IA-63) con un paso que su propia configuración de seguridad prohíbe: ninguna revisión cruzó la decisión con los *hooks*, y apareció la primera vez que se integró un PR apilado. (2) El sistema de permisos rechazó un `git reset --hard` para descartar el rebase local; se hizo el merge en una rama local nueva desde la versión remota y se subió como avance normal, sin borrar nada. La rama local rebasada quedó desalineada y se dejó para que el usuario decida |

### IA-75 · T-04: esqueleto NestJS + Prisma + Docker — solo API

| Campo | Contenido |
|---|---|
| Fecha | 22-11-2026 |
| Herramienta | Claude Code 2.1.330 con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | Paráfrasis fiel (el original es largo): el usuario pide empezar el trabajo de la API sin esperar un "procede"; revisar bien el contexto de los dos repos (instrucciones, reglas, Clean Architecture, contrato, Issues y forma de trabajar); elegir el orden de las tareas y si va todo en un PR o en varios; considerar que el motor del juego todavía no existe y si eso afecta a integrar en `main`; avisar de cualquier regla rara o inconsistencia en vez de ignorarla; y seguir buenas prácticas sin llegar a lo avanzado. Antes pidió que los commits y PR salgan solo con la cuenta de la universidad |
| Resultado | Issue #17 (T-04): proyecto NestJS 12.5.0 en ESM con TypeScript 6; módulos `auth`, `users`, `progress`, `leaderboard`, `levels` y `health` con sus cuatro carpetas de capas; `UseCase<I, O>` (D-38); configuración validada al arrancar; `PrismaService` con el adaptador de Prisma 7.10.1; esquema y migración inicial (con `citext`, la secuencia `levels_change_seq` y su *trigger*); ESLint con las reglas de capas de ARQ-01-API §8 y la prohibición de `$queryRawUnsafe`; Jest en modo ESM con tres proyectos y los umbrales de D-58; `Dockerfile` multi-stage, `docker-compose.dev.yml` y `.env.example` |
| Modificaciones del equipo | La revisión de otro integrante (24-11-2026) encontró que `IA-51` ya existía en el `AI_USAGE.md` de la app (los IDs se comparten entre repos): la entrada pasó a `IA-75`. Preguntó si la secuencia `levels_change_seq` generaba una migración nueva; `prisma migrate diff` desde las migraciones y contra la base real salió vacío. Pidió construir la imagen Docker y levantar `docker-compose.dev.yml`, que sigue pendiente. @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) El esquema Prisma de ARQ-04-API era de Prisma 6: en Prisma 7 la URL de la base ya no va en `schema.prisma`. Lo detectó `prisma validate` y se adaptó (la URL pasa a `prisma.config.ts`, el cliente usa un adaptador). (2) La regla de ESLint "un módulo no importa la infraestructura de otro" no se disparaba, porque los imports relativos no llevan `modules/` en la ruta. Lo detectó una prueba con archivos de muestra que debían fallar. (3) `npm audit` marcó un *high* en `effect` (dependencia del CLI de Prisma); se resolvió con un `override` a una versión parcheada de la misma versión mayor. (4) La plantilla oficial de Nest 12 trae Vitest y oxlint, pero el proyecto decidió Jest y ESLint; se siguió lo decidido y se dejó anotada la diferencia. (5) Los umbrales de cobertura por capa hacen fallar a Jest mientras la capa no tiene código; ahora se activan solos cuando aparece. (6) Mutación manual: bajar el mínimo del secreto JWT a 8 bytes hizo fallar una prueba, lo que confirma que la prueba protege la regla. (7) El `Dockerfile` y `docker-compose.dev.yml` **no se pudieron probar de punta a punta**: el disco `C:` de la máquina quedó lleno y Docker Desktop pasó a solo lectura durante la construcción de la imagen. Solo se verificó que PostgreSQL 18.7 con la migración funciona (7 pruebas de integración). Queda pendiente construir la imagen y arrancar la API en contenedor |

### IA-76 · TEC-05: errores Problem Details, salud, Swagger y endurecimiento HTTP — solo API

| Campo | Contenido |
|---|---|
| Fecha | 22-11-2026 |
| Herramienta | Claude Code 2.1.330 con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | El mismo pedido de IA-51 (avanzar sin esperar un "procede", siguiendo las reglas del proyecto y avisando de lo que parezca raro), aplicado al Issue #15. La IA eligió el orden: TEC-05 va antes que las historias porque todas necesitan el filtro de errores |
| Resultado | Issue #15 (TEC-05): jerarquía `DomainError` y catálogo de problemas (D-51); `GlobalExceptionFilter` que atrapa también los errores del framework; identificador de correlación y registro de accesos sin cuerpos (SEC-WEB-06); `ValidationPipe` con *whitelist* y errores con JSON Pointer; helmet, límite de 100 KB y *throttler* con `Retry-After`; `GET /health` por capas; Swagger en `/docs` generado desde `openapi.yaml`; verificador de respuestas contra el contrato en las pruebas |
| Modificaciones del equipo | La revisión de otro integrante (24-11-2026) encontró que el límite estricto de `/v1/auth/*` se saltaba cambiando mayúsculas en la ruta (`/V1/AUTH/login`): se corrigió y se agregó una prueba. Sugirió un tiempo máximo para `/health` (hecho), reutilizar la comprobación de carpeta del contrato en `externalValue` (hecho) y documentar por qué otros 4xx salen como `validation-failed` (hecho). La entrada pasó de `IA-52` a `IA-76`. @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La IA supuso que Nest dejaba pasar el `type` del error de `body-parser` y programó un código `malformed-json`; en realidad Nest convierte el `SyntaxError` en `BadRequestException`. Lo detectó una prueba e2e y se eliminó esa rama muerta. (2) `@nestjs/throttler` es CommonJS y `@nestjs/common` 12 es ESM: Jest falla con "require(esm) in a cycle" aunque Node real funciona. Se resolvió precargando ambos antes de las pruebas (`test/support/preload.ts`), y se comprobó con un arranque real de `node dist/main.js`. (3) Las rutas POST de Nest devuelven 201 por defecto; las rutas de prueba que imitan el login tuvieron que fijar 200 como dice el contrato. (4) El *throttler* pone `Retry-After-<nombre>` para los límites con nombre, y el contrato pide `Retry-After`: se sobrescribió el guard. (5) Los esquemas del contrato usan un `$id` absoluto de un dominio de ejemplo, y el lector de referencias intentaba descargarlos: se añadió un resolvedor que lee solo `docs/contracts/`. (6) Comprobación de mutación sobre tres controles (quitar `forbidNonWhitelisted`, helmet y `Retry-After`): las pruebas fallaron en los tres casos. (7) La prueba de `PrismaHealthProbe` con la base disponible no se pudo ejecutar al principio porque Docker quedó sin disco; después se corrió contra un PostgreSQL 18 de usar y tirar y pasó. (8) La IA no vio que el límite estricto dependía de mayúsculas y minúsculas de la ruta, y el primer arreglo que probó (`case sensitive routing` de Express) no hacía efecto porque el router ya estaba creado; la prueba que debía devolver 404 devolvió 429 y mostró que lo que arreglaba el hueco era comparar en minúsculas |

### IA-77 · API-01: registro de cuentas (`POST /v1/auth/register`) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #8 (API-01): `PasswordPolicy` (15 a 128 caracteres contados como puntos de código, lista de contraseñas comunes de 327 entradas), `RegisterUserUseCase` con los puertos `IUserRepository`, `IPasswordHasher` e `ITokenIssuer`, `Argon2PasswordHasher` (argon2id, 19 MiB), `JwtTokenIssuer` (HS256, 24 h, solo `sub` y `role`), `PrismaUserRepository` (los índices únicos `citext` deciden qué está repetido, también con peticiones simultáneas), `AuthController` con `RegisterDto` y el cableado de `auth` y `users`; pruebas unitarias, de integración (PostgreSQL) y e2e contra `openapi.yaml`; dependencias `argon2` 0.45.2 y `@nestjs/jwt` 12.0.5, verificadas en npmjs.com (SEC-AGT-04) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La lista de contraseñas comunes de la NCSC tiene entradas que son volcados hexadecimales de otro texto (`$HEX[...]`): se filtraron. (2) Con el mínimo de 15 caracteres casi todas las contraseñas comunes ya salen como `too-short`, y solo 327 de las 100 000 de la lista tienen 15 o más; ampliar la cobertura (por ejemplo, rechazar una palabra común repetida) es una decisión del equipo. (3) Comprobación de mutación: quitar `toLowerCase()` del correo hizo fallar 2 pruebas y desactivar la política de contraseñas hizo fallar 8. (4) Las pruebas de integración y e2e de registro necesitan PostgreSQL, así que `npm run test:e2e` ya no corre sin `DATABASE_URL`. (5) Las imágenes `alpine` de Docker necesitan la versión *musl* de `argon2`: el paquete la trae, pero la imagen Docker no se pudo construir en esta máquina, así que sigue sin probarse |

### IA-78 · API-02: inicio de sesión y guard de JWT (`POST /v1/auth/login`) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #9 (API-02): `LoginUseCase` (mismo error y mismo trabajo con un correo inexistente que con una contraseña errónea, comparando contra un hash que no es de nadie), `verify` en `Argon2PasswordHasher`, `findCredentialsByEmail` en `PrismaUserRepository`, `JwtTokenVerifier` (HS256 fijo), `JwtAuthGuard` global con denegación por defecto y `@Public()` solo en registro, login y salud, `@CurrentUser()`, `LoginDto` y la ruta; pruebas unitarias, de integración y e2e contra `openapi.yaml`, y las rutas de prueba de los e2e adaptadas (la ruta falsa de login se sustituyó por la real) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Comprobación de mutación sobre tres controles: un guard que deja pasar todo hizo fallar 12 pruebas, aceptar también HS512 hizo fallar 1 y saltarse el hash de relleno del login hizo fallar 1. (2) El guard va después del límite de peticiones (`APP_GUARD` en ese orden), para que las peticiones sin token también cuenten. (3) Una petición sin cabecera `Authorization` es un 401 sin más, y una con otro esquema o un token inservible dice `invalid_token` (RFC 6750 §3); la respuesta nunca dice por qué falló el token. (4) Con la denegación por defecto, las rutas de prueba de `TEC-05` tuvieron que marcarse `@Public()`. (5) La igualdad de tiempo entre "correo inexistente" y "contraseña errónea" se prueba contando las comprobaciones de hash, no midiendo tiempo, porque una medición real sería inestable en CI |

### IA-79 · LVL-01: descarga de niveles por cambios (`GET /v1/levels`) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 24-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #12 (LVL-01): `LevelCursor` (el último `change_seq` en base64url canónico), `topologiesToDeliver` (un nivel de Hexa Sort con topología `any` llega con cualquier figura), `ListLevelsUseCase` con el puerto `ILevelRepository`, `PrismaLevelRepository`, `ListLevelsQuery`, `LevelsController` público y el cableado de `levels`; pruebas unitarias, de integración (incluye que el *trigger* de la base da un número nuevo al actualizar un nivel) y e2e contra `openapi.yaml`, con los niveles de ejemplo del contrato |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Comprobación de mutación sobre tres controles: cambiar `>` por `>=` en el cursor hizo fallar 5 pruebas, quitar `any` para Hexa Sort hizo fallar 9 y quitar `@Public()` hizo fallar 20. (2) Al decodificar el cursor, base64url tiene varias escrituras de los mismos bytes (`MTJ` y `MTI` son `12`): sin comparar con la forma exacta que escribe el servidor, un cursor distinto valdría lo mismo. Lo detectó una prueba con ese alias. (3) El contrato dice que la ruta es pública, y con la denegación por defecto de API-02 hubo que marcarla `@Public()` a propósito. (4) La carga de los 25 niveles incluidos (D-61, `prisma/seed/levels/`) no está en ningún Issue de la API y no se hizo aquí |

### IA-80 · LVL-02 (parte 1): geometría de las topologías y reglas estructurales de Hexa Fit — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #13 (LVL-02), primera de tres partes apiladas (D-137): `neighborsOf` e `isConnected` para hexágonos, cuadrados, triángulos y cubos (anexos de `02-RN-TOPOLOGIAS`), y `checkFitStructure` con RN-HF-12 a, b, c, d, e y g, las celdas con la longitud de la topología y las celdas repetidas; cada problema con su JSON Pointer y la regla como `code`; pruebas con el ejemplo compartido E-HF-NIVEL y sus variaciones, y en cuadrados |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La tercera variación de E-HF-NIVEL en `02-RN-NIVELES` §4 ("A ocupa `{(0,0),(1,0),(2,0)}`, pasa (a)–(e) en el backend") no se cumple tal como está escrita: esas celdas se solapan con la solución de B y falla (d). Para probar lo que quiere decir (pasa en el backend y falla (f) en la app) la prueba también mueve B a las celdas que quedan. (2) El documento de topologías (`02-RN-TOPOLOGIAS`) solo está en el repo de la app, pero el validador de la API necesita sus anexos (vecinas, tablero por defecto): se leyeron de ahí. (3) Comprobación de mutación sobre tres reglas: permitir el solape, quitar la regla de movimientos y quitar la conectividad hicieron fallar 1, 2 y 2 pruebas |

### IA-81 · LVL-02 (parte 2): reglas estructurales de Hexa Sort y tableros por defecto — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #13 (LVL-02), segunda de tres partes apiladas (D-137): `defaultSortBoard` para las cuatro topologías (RN-TOP-11) y `checkSortStructure` con RN-HS-12 (generación coherente, pilas dentro del tablero, colores de la paleta, bloque de cima de menos de 10 fichas y al menos una celda vacía), con las celdas de la topología y las repetidas; pruebas con los niveles de ejemplo del contrato |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Los documentos no dicen dónde empiezan los tableros por defecto de cuadrados y cubos (RN-TOP-11 solo da el tamaño): se tomó el origen en `(0,0)` y `(0,0,0)` y se dejó escrito en el código, para que un nivel que necesite otras celdas declare su propio `board`. Solo afecta a niveles de Hexa Sort con pilas iniciales fuera de hexágonos, que hoy no existen. (2) "Parámetros de generación coherentes" (RN-HS-12) no dice qué es coherente: el esquema ya acota las alturas y los bloques, y solo falta que la altura mínima no supere a la máxima. (3) "Bloque de cima de 10 o más" se entendió como las fichas seguidas del mismo color al final de la pila, no como cualquier bloque de la pila. (4) Comprobación de mutación sobre tres reglas: subir el límite de la cima, quitar la paleta y quitar la celda vacía hicieron fallar 1, 2 y 1 pruebas |

### IA-82 · LVL-02 (parte 3): rutas de administrador para publicar y actualizar niveles — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #13 (LVL-02), tercera y última de las partes apiladas (D-137): `RolesGuard` y `@Roles` (SEC-API-05), `AjvLevelSchemaChecker` (el esquema del contrato leído de `docs/contracts`), `LevelValidator` (esquema, convención del `id` de D-47 y reglas de las dos variantes), `UpsertLevelUseCase`, `create`, `update` y `findVersion` en `PrismaLevelRepository` (la versión va en la condición del `UPDATE`) y `POST /v1/levels` y `PUT /v1/levels/{id}`; pruebas unitarias, de integración (incluye dos peticiones a la vez) y e2e contra `openapi.yaml`; `ajv` y `ajv-formats` pasan a dependencias de producción |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La primera versión de la prueba de la regla "la versión debe subir" no la probaba: el *fake* del repositorio repetía la regla, y quitarla del caso de uso no hacía fallar nada. Lo detectó la comprobación de mutación; el *fake* ya no la aplica y la regla del adaptador se prueba con PostgreSQL. (2) Un fallo de las pruebas e2e (401 en vez de 403) era de la prueba: el login rechaza el campo `displayName` que se le mandaba por error; la respuesta del servidor era la correcta. (3) La regla de que el `id` diga la topología (`fit-hex-001` con topología `hex`, D-47) no estaba en el esquema ni en RN-HF-12; se agregó como `rn-com-70-id`. (4) Comprobación de mutación: quitar `@Roles` hizo fallar 1 prueba, quitar la regla de la versión 2 y quitar la de "no existe" 1. (5) Con la aplicación compilada y una base real: `/health` 200, la descarga pública 200 y la publicación sin token 401 |

### IA-83 · API-03 (parte 1): consolidación del progreso y política de plausibilidad — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #10 (API-03), primera de tres partes apiladas (D-137): `ProgressConsolidator`, el port a TypeScript de la consolidación de `docs/contracts/check_contracts.py` (unión de niveles, máximo del récord, mejor intento de cada nivel entero por el criterio de la variante, y la fecha más antigua como último desempate) probado con E-COM-2 (cualquier orden, repetir, envío parcial); y `PlausibilityPolicy` (estrellas de 1 a 3, puntaje de 0 al tope de la variante, fecha no más de 5 minutos en el futuro) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Los documentos piden "un tope por variante (configurable)" pero no dan números. Los topes iniciales (`hexa-lines` 1 000 000, `hexa-merge` 10 000 000, `hexa-sort` 1 000 000) son una suposición generosa de la IA que el equipo debe sustituir por lo que cada variante puede alcanzar. (2) Hexa Fit no tiene puntaje (solo estrellas, tiempo y movimientos), así que un resultado de Fit sin estrellas no es plausible. (3) Comprobación de mutación: quitar los movimientos del criterio de Fit, invertir el puntaje de Sort y no copiar las secciones hicieron fallar 1 prueba cada uno; una mutación del último desempate sobrevivió porque cualquier elección determinista cumple la regla, y se agregó una prueba de que el orden de los argumentos no cambia el resultado cuando dos intentos son el mismo instante escrito distinto. (4) El criterio de orden de la consolidación es el mismo del ranking (RN-COM-101 a 103), así que la parte del ranking (API-04) puede reutilizarlo |

### IA-84 · API-03 (parte 2): leer el progreso (`GET /v1/me/progress`) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #10 (API-03), segunda de tres partes apiladas (D-137): `GetProgressUseCase` con el puerto `IProgressRepository`, `PrismaProgressRepository` (una fila por usuario y variante) y `GET /v1/me/progress`, con el usuario del token y nada más; pruebas unitarias, de integración y e2e contra `openapi.yaml`, incluida la de SEC-API-01 (nadie ve el progreso de otro) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Una prueba de la IA esperaba un 400 cuando se manda `?userId=` en la consulta; la ruta no tiene DTO de consulta, así que el parámetro simplemente no se lee y la respuesta correcta es el progreso del usuario del token. Se corrigió la prueba, no el servidor: lo que importa a SEC-API-01 es que ese valor no llegue al repositorio. (2) Comprobación de mutación: quitar el filtro por usuario del repositorio hizo fallar 3 pruebas y pasar un usuario fijo desde el controlador hizo fallar 4 |

### IA-85 · API-03 (parte 3): caso de uso de la sincronización del progreso — solo API

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code con Claude Sonnet 5.5 (`claude-sonnet-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "Continua con las tareas, sin esperar mi procede" (sigue el pedido de IA-75: avanzar en el orden elegido por la IA, siguiendo las reglas del proyecto) |
| Resultado | Issue #10 (API-03), tercera de cuatro partes apiladas (D-137; la IA pasó de tres a cuatro al ver el tamaño): los puertos `IClock`, `ILevelCatalog`, `IProgressSchemaChecker` y `ITransactionRunner` (con su unidad de trabajo: bloquear la fila del usuario y la variante, guardar el progreso y los mejores intentos) y `SyncProgressUseCase` (forma del cuerpo y de cada sección para la variante de la ruta, plausibilidad, existencia del nivel para esa variante y figura, consolidación en una transacción y respuesta con el valor consolidado de lo enviado); pruebas con E-COM-2, repetir y enviar solo el nivel que cambió |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La forma de cada sección para la variante de la ruta no se puede comprobar con `progressUpdate` solo (acepta las tres formas): se compone `{gameId de la ruta, sections del cuerpo}` y se valida contra `gameProgress`, que ya trae esa regla por variante en el contrato. (2) Comprobación de mutación sobre cinco controles: responder todo lo guardado, no comprobar la existencia del nivel, no comprobar la plausibilidad y aceptar un nivel de otra variante hicieron fallar 3, 4, 4 y 1 pruebas; aceptar la topología `any` en cualquier variante sobrevivió y se agregó una prueba (la API no debe confiar en que el catálogo solo tiene filas válidas). (3) Una fila de `progress` que todavía no existe no se puede bloquear con `FOR UPDATE`: la parte 4 la crea con `ON CONFLICT DO NOTHING` antes de bloquearla, para que dos primeras sincronizaciones a la vez no choquen. (4) Los resultados de Hexa Sort con topología `any` se aceptan en la sección de cualquier figura (RN-COM-75) |

### IA-95 · Aprobación de Antigravity como segunda herramienta de agente (D-159) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 25-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | En la revisión de los PR de PRG-03 (app #142 y #147), Claude señaló que se habían hecho con Antigravity, que no estaba aprobada (D-86, D-87), y propuso tres opciones: aprobarla, registrar una excepción o rehacer los PR. El usuario respondió "1A, 2A, 3A, 4C, 5 lo que creas recomendado y sube las ramas y actualiza los repos" |
| Resultado | Rama `docs/approve-antigravity` en los dos repos (`/paired-change`). D-159 en `DECISIONES.md` de cada repo. Documentos compartidos, copiados byte a byte: `docs/ai/APPROVED-TOOLS.md` (fila de Antigravity con sus cuatro condiciones; Claude Code sigue como principal y única con configuración), ADR-001 §2.6 (revisión 2.3) y SECURITY-BASELINE §6. Fila de Antigravity en la §1 de este archivo |
| Modificaciones del equipo | El usuario eligió la opción A, la recomendada era B (excepción puntual). Las cuatro condiciones las redactó Claude a partir de los controles que Antigravity no recibe de `.claude/` (SEC-AGT-02, 03, 05); el equipo las confirmó (registrado el 04-12) |
| Lecciones | Una herramienta que no lee `.claude/` deja sin efecto los permisos y los *hooks* de agente; lo único que aplica igual son los *hooks* de git y el CI. Por eso la aprobación lleva condiciones de uso y no solo la fila de la lista |

### IA-101 · Despliegue y audio en los documentos compartidos (D-121, D-122 y D-150) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 26-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | La misma revisión de los pendientes de la app: "B con paired-change" (D-121), "A en el mismo paired-change" (D-122), "A" (D-150) y "A, arma los PR" |
| Resultado | Sin Issue propio (decisiones; se implementan en TEC-10, api #16, y NAV-02, app #25). SECURITY-BASELINE: SEC-WEB-01 suma la clave del CI restringida al script de despliegue con el usuario `deploy` (D-121), y SEC-WEB-03 y el Environment `production` suman la huella del servidor en `EC2_KNOWN_HOSTS` (D-122). ADR-001 §2.1: el audio usa `audioplayers` (D-150), revisión 2.4. D-121, D-122, D-128 (las horas reales en el PR, en los dos repos) y D-150 en el `DECISIONES.md` de la API, con el mismo texto que en la app. Dos PR enlazados, uno por repo |
| Modificaciones del equipo | El usuario eligió B en D-121 (un usuario `deploy` con `sudo` solo para el script, en vez de restringir la clave de `ubuntu`) y pidió que el control quedara en SECURITY-BASELINE con `/paired-change` y no solo en `DEPLOY.md`. Pidió que D-122 fuera en el mismo cambio, y confirmó después que D-128 aplica también a la API |
| Lecciones | La descripción original de D-122 decía que sin verificar la huella el CI le entregaba la clave a un servidor falso; en SSH la clave privada nunca viaja (RFC 4252 §7), y el riesgo real es hablar con un impostor |

### IA-102 · Horas reales en cada PR (T-11, D-128) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 26-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | La misma revisión de los pendientes: "Elijo D" (D-128), "D128 Sip" (también en la API) y "Sí, arranca con D-128, y mergea los PR que esten listos" |
| Resultado | Issues app #161 y api #65 (T-11). En los dos repos: la sección `## Real hours` de la plantilla de PR, el workflow `.github/workflows/pr-body.yml` (falla sin la línea `- Real hours: <n>`; corre también al editar la descripción, la lee por `env`, tiene su propio `concurrency` y no corre en los PR de Dependabot), y `/implement-story` y `/ai-usage`, que piden el número a la persona. En la app: `tool/hours_report.dart`, que suma las horas de los PR integrados de los dos repos por Issue, a partir de `Closes`/`Refs #n`, y las compara con `PLAN-ENTREGA.md` §5; el plan (§2, §4 y T-11 en M1), `README.md` y ESTRATEGIA-PRUEBAS §9. La expresión del workflow se probó con 9 descripciones de ejemplo (con CRLF, sin número, con texto, solo dentro de un comentario) y el reporte, contra los PR reales de M1 |
| Modificaciones del equipo | El usuario eligió D entre cuatro opciones y confirmó que aplica a los dos repos. La revisión obligatoria del *ruleset* y el campo **Horas reales** del tablero los hace él a mano. Las horas de este PR las anota él |
| Lecciones | GitHub guarda la descripción de un PR con CRLF, así que la comprobación quita `\r` antes de buscar la línea; sin eso, una descripción bien llena fallaba. La primera versión del workflow tenía un nombre de paso con `: ` sin comillas, que YAML lee como un mapa: GitHub no lo corrió y no avisó en el PR (solo marcó una ejecución fallida en el *push*). Se detectó porque el check `real-hours` no aparecía, y se validó después con el paquete `yaml` de Dart |

### IA-105 · Dos decisiones abiertas que salieron de las revisiones (D-167 y D-168) y horas reales opcionales y fuera del CI (D-169) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 27-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | "si haces codigo o arreglas cosas estas chequeando con los skills de arqui y seguridad…" "las nuevas solo anotalas y despues vemos" y, sobre las horas reales, "Las tareas a mano de D-128" (no se van a hacer) y "si lo de validar horas ya no es obligatorio, pues quitalo del ci y descarta" |
| Resultado | `architecture-reviewer` y `security-reviewer` revisaron los PR #160 a #164 y api #64 y #66. Dos de sus hallazgos son decisiones del equipo y quedan abiertas en `PENDIENTES.md`, cada una con sus opciones y una recomendación: D-167 (qué recibe el jugador si su nivel ya no está al empezar) y D-168 (si se validan las horas reales). Los demás hallazgos quedaron anotados en los Issues que los van a resolver. D-169, en los dos repos: se borra `pr-body.yml`, la línea `- Real hours:` de la plantilla queda opcional, `/implement-story` y `/ai-usage` solo ofrecen anotarla, no se crea el campo del tablero y no se completan las horas de M1; `tool/hours_report.dart` sigue. D-168 se descartó porque, sin el *check*, no hay nada que validar. `PLAN-ENTREGA.md`, `ESTRATEGIA-PRUEBAS.md` y `README.md` al día |
| Modificaciones del equipo | El usuario pidió solo anotar D-167 y D-168, sin decidir todavía, y eligió no hacer las tareas a mano de D-128 entre tres alcances (solo el arreglo del reporte, las tareas a mano o todo D-128) y después pidió sacar el *check* del CI y descartar D-168 |
| Lecciones | Correr solo los scripts del CI no reemplaza a los revisores: desde ahora, los dos revisores corren antes de abrir cada PR |

### IA-109 · API-03 (parte 4): ruta `PUT /v1/me/progress/{gameId}` — solo API

| Campo | Contenido |
|---|---|
| Fecha | 28-11-2026 |
| Herramienta | Claude Code con Claude Opus 5.5 (`claude-opus-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | Paráfrasis fiel: "Vamos a avanzar con el orden recomendado; respeta la arquitectura limpia, las buenas prácticas y todas las instrucciones y el plan del proyecto; revisa los PR prioritarios y sigue adelante hasta terminar, actualizado con lo último que se hizo" |
| Resultado | Issue #10 (API-03), cuarta y última parte apilada (D-137): `SyncProgressParams` (el `gameId` de la ruta, lista cerrada → 400), `PUT /v1/me/progress/{gameId}` en `ProgressController` (el usuario sale del token y el cuerpo se pasa sin confiar en él al caso de uso), y la composición en `ProgressModule` (esquema, transacción, reloj y política de plausibilidad) y en `LevelsModule` (exporta el puerto `ILevelCatalog`). Prueba e2e `test/e2e/progress-sync.spec.ts` (33 casos, cada respuesta validada contra `openapi.yaml`): E-COM-2 a través de la API en los dos órdenes, repetir el envío y enviar solo el nivel que cambió; el flujo de las cuatro variantes con lectura posterior; las filas de `best_attempts`; resultados imposibles (RN-COM-108) sin guardar nada; cuerpos y rutas inválidos; SEC-API-01; y 8 sincronizaciones simultáneas sin perder niveles. Trazabilidad de RF-72 y RF-93 completa |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Las pruebas se escribieron primero y fallaron por la razón esperada (404). (2) La IA clasificó mal dos casos como `implausible-result`: cuatro estrellas y un id `fit-…` en Hexa Sort. El esquema del contrato ya los rechaza (`maximum` de las estrellas y el patrón del id por variante), así que responden `validation-failed` antes de llegar a la plausibilidad; se movieron al grupo de validación, y la prueba de "un resultado imposible rechaza todo el envío" pasó a usar un nivel no publicado y a comprobar el `code`. (3) El módulo `progress` solo conoce el puerto del catálogo de niveles: `LevelsModule` exporta el token, no el adaptador de Prisma |

### IA-110 · API-04 (parte 1): políticas de ranking, casos de uso y caché — solo API

| Campo | Contenido |
|---|---|
| Fecha | 28-11-2026 |
| Herramienta | Claude Code con Claude Opus 5.5 (`claude-opus-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | El mismo pedido de IA-109 (avanzar en el orden recomendado respetando la arquitectura y las reglas del proyecto, hasta terminar la parte de la API) |
| Resultado | Issue #11 (API-04), primera de tres partes apiladas (D-137). Dominio: `IRankingPolicy` con `EndlessRanking`, `FitLevelRanking`, `SortLevelRanking` y `LevelsGlobalRanking`, y `RankingPolicies.for` (RN-COM-100 a 105). El orden es una lista de criterios, para que la base ordene con la misma lista. Aplicación: el puerto de solo lectura `IBestAttemptReader`, `GetLeaderboardPageUseCase` (la página, igual para todos), `GetLeaderboardUseCase` (400 si se pide un nivel en una variante sin niveles, 404 si el nivel no está publicado para esa variante y figura, y la posición propia aparte de la caché) y `CacheAspect` en `common/application/aspects/` (D-42: con caducidad, una sola ejecución para dos pedidos iguales a la vez, sin guardar errores y con tamaño acotado). Pruebas con E-COM-3 y *fakes* escritos a mano |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) La caché de 30 s solo puede guardar lo que es igual para todos: si guardara la respuesta con `me`, un usuario vería la posición de otro, así que la página y la posición propia son dos pasos (ARQ-03-API §4 ya lo pedía). (2) La clave de la caché incluye `offset` y `limit`, que el cliente elige: sin un tope de entradas, alguien podría llenar la memoria pidiendo páginas distintas, así que `CacheAspect` olvida las más viejas. (3) Para responder el 404 del contrato, `leaderboard` necesita el catálogo de `levels`, una dependencia que no estaba en el diagrama de ARQ-01-API; se usa solo el puerto, como en `progress` |

### IA-111 · API-04 (parte 2): lectura del ranking en PostgreSQL — solo API

| Campo | Contenido |
|---|---|
| Fecha | 28-11-2026 |
| Herramienta | Claude Code con Claude Opus 5.5 (`claude-opus-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | El mismo pedido de IA-109 (avanzar en el orden recomendado respetando la arquitectura y las reglas del proyecto, hasta terminar la parte de la API) |
| Resultado | Issue #11 (API-04), segunda de tres partes apiladas (D-137): `PrismaBestAttemptReader`, el adaptador de `IBestAttemptReader`. Construye el `ORDER BY` de `ROW_NUMBER()` con los criterios de la política del dominio, con `achieved_at` y `user_id` como desempate; el ranking global de Fit y Sort agrupa por jugador (niveles completados y suma de estrellas). De `users` solo lee `display_name`. Prueba de integración con PostgreSQL: E-COM-3, el mismo orden que `compare` del dominio con empates en todos los criterios, ranking global, filtro por variante, figura y nivel, páginas, posición propia y que ninguna fila trae el correo |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Comprobación de mutación: al invertir el desempate por `user_id` en el SQL, la prueba "la base ordena como el dominio" solo falló en 1 de 3 rankings, porque con 12 jugadores ninguna combinación de valores se repetía en Fit y Sort. Con 24 jugadores falla en los 3. Invertir el desempate por fecha también la hace fallar. (2) Lo único que entra al SQL sin ser un parámetro son los nombres de columna, y salen de una lista fija del adaptador, nunca de la petición (SEC-WEB-05). (3) `ROW_NUMBER()` devuelve `bigint`, que Prisma entrega como `BigInt`; se convierte a `int` en la consulta |

### IA-129 · API-04 (parte 3): ruta `GET /v1/leaderboard/{gameId}` — solo API

| Campo | Contenido |
|---|---|
| Fecha | 30-11-2026 |
| Herramienta | Claude Code con Claude Opus 5.5 (`claude-opus-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | El mismo pedido de IA-109, retomado el 30-11 tras una interrupción: "prosigue con las tareas, lo que falte [...] respetar las reglas [...] arquitectura clean, principios SOLID [...] y los patrones de diseño" |
| Resultado | Issue #11 (API-04), tercera y última parte apilada (D-137): `LeaderboardController` con `LeaderboardParams` y `LeaderboardQueryDto` (el contrato `getLeaderboard`), `@PublicWithOptionalUser()` y `@OptionalCurrentUser()` para leer al usuario de un token válido en una ruta pública, y el cableado de `LeaderboardModule` con `GetLeaderboardPageUseCase` envuelto en `CacheAspect` (30 s, 1000 páginas como tope). Pruebas: `test/e2e/leaderboard.spec.ts` (E-COM-3 por la API, el flujo de las cuatro variantes, la caché, los 400 y los 404, cada respuesta validada contra `openapi.yaml`) y `test/unit/modules/auth/jwt-auth.guard.spec.ts`. ARQ-01, ARQ-03 y la trazabilidad de RF-74 al día |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) Al retomar la rama, la cobertura mostró que ninguna prueba ejercía la rama del guard que vuelve a lanzar un error del verificador que no es `UnauthorizedError`; sin ella, un cambio que tragara cualquier error dejaría pasar como anónimo un fallo real. Se agregó la prueba unitaria del guard con un *stub* escrito a mano (D-56). (2) Un token vencido en esta ruta no es un 401: el contrato declara `security: [{}, bearerAuth]` y no tiene respuesta 401, así que la petición sigue como anónima. (3) Las revisiones de los subagentes `architecture-reviewer` y `security-reviewer` no encontraron nada bloqueante; por ellas el modo opcional del guard quedó escrito en ARQ-03, la lista de figuras de la consulta sale de `TOPOLOGIES` del dominio y el *stub* del verificador dejó de usar `jest.fn` (D-56) |

### IA-131 · Seed de niveles: publicar al desplegar los niveles incluidos en la app (D-61) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 30-11-2026 |
| Herramienta | Claude Code con Claude Opus 5.5 (`claude-opus-5-5`), con los permisos y hooks de `.claude/` |
| Prompt | "prosigue con las tareas, arranca con cada una, lo que falte [...] respetar las reglas, normas, instrucciones que tiene el proyecto [...] arquitectura clean, principios SOLID [...] los patrones de diseño", después de proponer como siguiente paso el *seed* de niveles de D-61, que no tenía Issue |
| Resultado | Issue hexablock-api#72, creado en esta sesión. **API:** la copia `prisma/seed/levels/` (los 25 niveles de `app/assets/levels/`, el mismo árbol de git), el puerto `IBundledLevelSource` y su adaptador `FileBundledLevelSource`, `PublishBundledLevelsUseCase` (valida todo con el `LevelValidator` de LVL-02 antes de escribir, crea lo que falta y solo actualiza con una versión mayor), la raíz de composición `src/seed.ts` y `seed.module.ts`, y el paso del `Dockerfile` que lo corre entre `prisma migrate deploy` y la API. Pruebas unitarias del caso de uso y del adaptador (incluida una que valida los 25 niveles reales) e integración con PostgreSQL (publica 25, la segunda vez no cambia ni el `change_seq`, respeta una versión mayor). ARQ-01, ARQ-03, ARQ-04 §5 y la trazabilidad. **App:** `tools/docs-check/check_shared.py` compara la copia de la API con la de la app (D-61) y su README |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | (1) El admin inicial que SEC-API-05 pone en el *seed* quedó fuera: no está decidido de dónde salen su correo y su contraseña en producción, y eso lo decide el equipo (regla 5 de `CLAUDE.md`). (2) La comprobación de la copia se probó a mano en los dos sentidos: un byte de más en un nivel y un archivo que falta hacen fallar `check_shared.py`. (3) El PR de la app debe integrarse después del de la API: si entra antes, el CI de `main` de la app falla porque `main` de la API todavía no tiene la copia. (4) El *seed* compilado se corrió dos veces contra una base nueva: 25 creados y luego 25 sin cambios. (5) Las revisiones de los subagentes `architecture-reviewer` y `security-reviewer` no encontraron nada bloqueante. Por ellas se agregó una prueba que arranca el `SeedModule` real (ninguna cubría su inyección ni la ruta de la copia), el cableado pasó a `LevelsSeedModule` para no ampliar lo que exporta `LevelsModule`, la prueba de los 25 niveles quedó en su propio archivo y `check_shared.py` rechaza los enlaces simbólicos en lugar de seguirlos |

### IA-137 · TEC-10: despliegue continuo en AWS y monitoreo de salud — solo API

| Campo | Contenido |
|---|---|
| Fecha | 30-11-2026 |
| Herramienta | Antigravity (Google) con Gemini 4 Neon (High) |
| Prompt | «implementar la historia TEC-10» y confirmaciones del usuario («1B, 2A mitiga la desventajas, 3 acepto recomendacion, ok») |
| Resultado | Issue `#16` (TEC-10), rama `feat/tec-10-continuous-deploy` apilada sobre la rama del seed de niveles (Issue `#72`). Archivos nuevos: `ops/docker-compose.yml`, `ops/Caddyfile`, `ops/deploy.sh`, `.github/workflows/deploy.yml`, `.github/workflows/health-check.yml`, `test/unit/ops/deploy-script.spec.ts` y `test/unit/ops/deploy-config.spec.ts`. Actualizaciones: `.claude/rules/ci-deploy.md`, `.github/pull_request_template.md`, `.dockerignore`, `docker-compose.dev.yml`, `README.md`, `docs/architecture/ARQ-01-API-GENERAL.md` y `docs/requirements/05-TRAZABILIDAD.md` |
| Modificaciones del equipo | El usuario eligió apilar sobre la rama del seed de niveles (opción 1B en lugar de la recomendada 1A desde `main`), unificar los archivos de producción en `ops/` mitigando la desventaja en `.dockerignore` y `docker-compose.dev.yml` (opción 2A), y mantener el PR acotado a TEC-10 dejando `docs/ops/DEPLOY.md` para W-05 (`#23`) y `SECURITY-BASELINE.md` para `/paired-change` (opción 3). El usuario configuró EC2 (`deploy`, `/opt/hexablock`, `/etc/sudoers.d/hexablock-deploy`) y `EC2_KNOWN_HOSTS` en el Environment `Production`, revisó las pruebas unitarias (D-59) y pidió ejecutar la revisión final de `security-reviewer` con el subagente de solo lectura (0 bloqueantes; nota D-159: se puede repetir con `security-reviewer` de Claude Code si el equipo lo requiere) |
| Lecciones | (1) Para evitar escalación de privilegios en `ops/deploy.sh`, `main()` fija `PATH`, `LC_ALL=C` y rutas absolutas y rechaza argumentos CLI, mientras la lógica de despliegue queda en funciones puras probables al importar el script en las pruebas unitarias. (2) La revisión de seguridad detectó mejoras preventivas antes del commit (`#!/bin/bash`, `LC_ALL=C`, limpieza del archivo temporal `.image-tag` ante error y restringir `build-and-push` en `workflow_dispatch` a `refs/heads/main`) |

### IA-144 · Los subagentes revisores corren en Sonnet con esfuerzo alto — compartido

| Campo | Contenido |
|---|---|
| Fecha | 30-11-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`); subagente `security-reviewer` |
| Prompt | Literal, en orden: "quiero que los sub agentes que lanzar architecture y seguridad sean sonnet lo que no se si medium o high"; "sonnet en high gasta mas que opus en medium?"; "entonces pon las 2 en high"; "sí, aplícalo en la api sin issue"; y "sí, hazlo en los dos repos" |
| Resultado | Sin Issue, a pedido del usuario. En los dos repos, el frontmatter de `.claude/agents/architecture-reviewer.md` y `security-reviewer.md` pasa de `model: inherit` a `model: sonnet` con `effort: high`; las herramientas (`Read, Glob, Grep`) y las instrucciones no cambian. Desde este cambio, las revisiones de estos subagentes corren en Sonnet y no en el modelo de la sesión. `security-reviewer` revisó el cambio en cada repo antes del PR: sin bloqueantes; APPROVED-TOOLS aprueba la herramienta, no el modelo |
| Modificaciones del equipo | Claude recomendó `high` para el revisor de arquitectura y `medium` para el de seguridad; el usuario preguntó por el costo y eligió `high` para los dos. Pidió el mismo cambio en `hexablock-api` y sin Issue. Queda para el equipo, de los revisores: si fijar el modelo de los revisores se registra como decisión |
| Lecciones | Por precio, Sonnet cuesta la mitad por token que Opus, y el esfuerzo cambia cuántos tokens genera, no su precio; en los revisores casi todo el gasto es la lectura de documentos, que el esfuerzo casi no cambia, así que Sonnet en `high` sale más barato que Opus en `medium` |

### IA-157 · TEC-04: integración continua del backend — solo API

| Campo | Contenido |
|---|---|
| Fecha | 02-12-2026 |
| Herramienta | Antigravity (Google) con Gemini 4 Neon (High) |
| Prompt | «Implementar la historia TEC-04», preguntas de verificación sobre la rama local y «Empezemos.» |
| Resultado | Issue `#14` (TEC-04), rama `ci/tec-04-backend-ci`. Workflow `.github/workflows/ci.yml` ampliado con los jobs `lint`, `test` (PostgreSQL 18.7 en `tmpfs`, migraciones y cobertura de D-58) y `build` (compilación TypeScript e imagen Docker sin `push`); script `tools/check-traceability.js` para `ESTRATEGIA-PRUEBAS` §6; pruebas unitarias en `test/unit/ops/ci-workflow.spec.ts`, `test/unit/ops/check-traceability.spec.ts` y `test/unit/common/presentation/access-log.spec.ts` (SEC-WEB-06); marca SEC-API-10 en `test/unit/modules/levels/ajv-level-schema-checker.spec.ts`; ajustes en `eslint.config.js`, `package.json` y `docs/requirements/05-TRAZABILIDAD.md` |
| Modificaciones del equipo | El usuario confirmó el plan y trabajar en rama aparte tras aclarar el estado de `main`, pidió ejecutar las revisiones de arquitectura y seguridad, reportó `2` horas reales, revisó las pruebas unitarias añadidas (D-59) y avisó al equipo del cambio en `.github/workflows/` (SEC-AGT-05). Con base en las revisiones (0 bloqueantes finales; nota D-159: se pueden repetir en Claude Code si el equipo lo requiere), se ancló `DESCRIBE_CALL_RE` al inicio de línea con IDs sintéticos en los *fixtures*, se restringió la exclusión de SEC-WEB-05 a `src/prisma/generated/`, se alineó `tools/*.js` en `package.json`, se separó `// Arrange` / `// Act` y se aclaró el pendiente de `LoggingAspect` (D-42) en `05-TRAZABILIDAD.md` |
| Lecciones | (1) `postgres:18.7-alpine` almacena datos bajo `/var/lib/postgresql/18/docker`, por lo que el montaje en RAM de CI usa `--tmpfs /var/lib/postgresql`. (2) El cliente generado de Prisma en `src/prisma/generated` contiene `$queryRawUnsafe`, así que la búsqueda de SEC-WEB-05 excluye solo `src/prisma/generated/`. (3) Al añadir `tools/check-traceability.js`, `eslint.config.js` necesita `tools/*.js` en `allowDefaultProject`. (4) Sin anclar al inicio de línea, una regex de trazabilidad captura los literales de sus propios *fixtures* y oculta faltantes reales |

### IA-166 · W-05: checklist de despliegue y operación en EC2 — solo API

| Campo | Contenido |
|---|---|
| Fecha | 03-12-2026 |
| Herramienta | Antigravity (Google) con Gemini 4 Neon (High) |
| Prompt | «Implementar issue W-05», «sigue» y «completa los campos de AI usage yo avise al equipo, tambien pasa el subagente» |
| Resultado | Issue `#23` (W-05), rama `docs/w-05-deploy-checklist`. Documento nuevo `docs/ops/DEPLOY.md` con la checklist de despliegue y endurecimiento de EC2 (`SEC-WEB-01`), variables de `/opt/hexablock/.env` (`SEC-WEB-04`), flujo de despliegue continuo y monitoreo (TEC-10), *rollback* (D-121), revocación de la clave SSH del CI (D-118, A-02), actualización de `EC2_KNOWN_HOSTS` al recrear la instancia (D-122), reinicios manuales por `/var/run/reboot-required` (D-120), respaldo/restauración de PostgreSQL (`SEC-WEB-08`) y cierre del proyecto (liberación de IP elástica, D-117). Índice `docs/README.md` actualizado |
| Modificaciones del equipo | El usuario revisó los cambios, avisó al equipo de la actualización documental en `docs/ops/` y pidió ejecutar la revisión final de `security-reviewer` con el subagente de solo lectura (0 bloqueantes; nota D-159: se puede repetir con `security-reviewer` de Claude Code si el equipo lo requiere). Con base en las dos pasadas del revisor se añadieron `chmod 600 <nuevo>.pem` y `ssh-keygen -y` manteniendo el comentario `hexablock-deploy` en la rotación SSH, `set -o pipefail` y retención de 7 días en el cron de `pg_dump` (`SEC-WEB-08`) y el ajuste de redacción en `AI_USAGE.md` |
| Lecciones | (1) El comentario inicial de W-05 mencionaba `~/.ssh/authorized_keys` (cuando el despliegue usaba `ubuntu`); al alinear el documento con D-121 quedó fijado `/home/deploy/.ssh/authorized_keys` más la comprobación de que `ubuntu` no conserve copia de la clave. (2) En los comandos de `pg_dump` y prueba de restauración se evitó cargar `.env` en la shell del usuario usando `$COMPOSE exec -T postgres sh -c ...` con las variables ya inyectadas en el contenedor, y en el cron es imprescindible `set -o pipefail` para que un fallo de `pg_dump` no permita que `gzip` devuelva éxito y ejecute la purga de respaldos anteriores (`SEC-WEB-08`, `SEC-AGT-09`) |

### IA-167 · G-08: documentación de la configuración aplicada de GitHub — solo API

| Campo | Contenido |
|---|---|
| Fecha | 03-12-2026 |
| Herramienta | Antigravity (Google) con Gemini 4 Neon (High) |
| Prompt | Literal: «implementar historia G-08» (y seguimientos «sigue», «sigues tarabajndo?») |
| Resultado | Issue `#18` (`G-08`), rama `docs/g-08-github-setup`. Documento nuevo `docs/ops/GITHUB-SETUP.md` con la configuración aplicada y verificada vía `gh api` el 03-12-2026 en `hexablock-api` y `hexablock-app` (propiedad y ajustes generales, tablero `HexaBlock Suite`, colaboradores y `CODEOWNERS`, ruleset `protect-main`, Environments y nombres de secretos/variables, controles de seguridad, `dependabot.yml`, inventario de workflows, flujo de PRs/`commitlint` y pasos de reconstrucción/auditoría); actualización de `docs/README.md`. Revisión de seguridad de solo lectura con subagente (0 bloqueantes; ajuste aplicado para precisar que `pr-title` ya puede agregarse a `protect-main` sin esperar a `TEC-04`) y validación de tablas e IDs |
| Modificaciones del equipo | No se pasó `security-reviewer` de Claude Code (D-159) porque el PR se hizo con Antigravity. El PR #79 se integró sin revisión registrada del equipo. Quedan por decidir, fuera de ese PR, dos puntos: añadir `/.github/` explícito en `.github/CODEOWNERS` de la API y si mencionar `workflow_dispatch` en `SEC-WEB-03` |
| Lecciones | (1) Al contrastar la configuración viva vía `gh api` se detectó que en `hexablock-api` el ruleset `protect-main` solo exige `docs` (faltan `pr-title`, ya activo en `main` desde G-07, y los checks de TEC-04), que el Environment `Production` usa `P` mayúscula en GitHub aunque `deploy.yml` indique `production`, que el Environment `release` de `hexablock-app` aún no existe y que los ajustes del repo permiten merge/rebase pero `protect-main` los restringe a `squash`. (2) Al tener `hexablock-app` ~100 ramas remotas, el clonado completo se bloqueó por tiempo; se validaron tablas e IDs con los archivos mínimos vía `gh api` y se comprobó el último ID de `IA-*` en `main` y los PRs abiertos |

### IA-182 · Campos pendientes de `AI_USAGE.md` de @DanielHaro28 (A-03) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 04-12-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Sonnet 5.5 (`claude-sonnet-5-5`) |
| Prompt | Literal: «A-03 termina esos campos, si son de revision de pruebas yo lo hice»; después, respuestas a las preguntas sobre los campos y «usa la actual y commit y PR y mergea cuando puedas» |
| Resultado | Issue app `#75` (A-03). En los dos repos se completaron los campos ⚠️ de las entradas de @DanielHaro28: revisión de pruebas, modificaciones de planificación, herramientas de IA-01 a IA-06 y la tabla de herramientas. Quedan los de los otros integrantes y la sección 4 |
| Modificaciones del equipo | @DanielHaro28 aportó los datos: revisó las pruebas y las aprobó sin cambios, revisó y aprobó lo de planificación, y confirmó las condiciones de Antigravity y el aviso del cambio de workflow. Pidió no incluir todavía el borrador de la sección 4 |
| Lecciones | Dejar los campos para el final obliga a reconstruir de memoria: las transcripciones de las primeras conversaciones no se registraron. Al completarlos quedó a la vista que dos PR hechos con Antigravity no pasaron los subagentes que pide D-159 |

### IA-214 · Revisar si la API sigue los patrones de la app y registrar la decisión de las pruebas de la API (api #83 a #86) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 08-12-2026 |
| Herramienta | Claude Code (extensión de VS Code) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: «quisiera saber si en la repo API estamos siguiendo el mismo patron de pruebas aspecto, capas y todo eso». Después: «abre el issue de Aspecto, Pruebas A, pasa la desicion y pon los issue» |
| Resultado | **Revisión de `hexablock-api`:** las 4 capas por módulo se cumplen y ESLint las controla con `no-restricted-imports`. También se cumplen las convenciones de prueba (`should_…_when_…`, AAA, ID en el `describe`, *fakes* a mano). **Faltan** `LoggingAspect` y `MetricsAspect`, que exigen D-42 y ARQ-03-API §4: en el código solo hay `CacheAspect`. La arquitectura de pruebas del curso (D-176), que solo se aplicó en la app, no está en la API. La tabla de dobles de ESTRATEGIA-PRUEBAS §4 usa nombres que no existen en el código. **Issues en la API:** #83 (T-18, los aspectos que faltan) y #84, #85 y #86 (T-19 a T-21, migrar las pruebas unitarias, de integración y e2e, un PR cada uno). **Documentos:** la decisión nueva quedó en el `DECISIONES.md` de los dos repos, con una nota en `PENDIENTES.md` y las filas de T-18 a T-21 en `PLAN-ENTREGA.md`. El cambio de documentos cita el Issue #84 |
| Modificaciones del equipo | La IA recomendó la opción B: migrar solo las pruebas unitarias de los casos de uso, por el plazo del 14-12. @DanielHaro28 eligió la **A**, migrarlas todas, para no dejar dos estilos de prueba, y pidió además el Issue de los aspectos. La IA separó la migración en tres Issues para no hacer un PR de unas 10 000 líneas. Los detalles que la IA adaptó de D-176 a la API todavía no los revisa el equipo: las carpetas `test/support/api/` y `test/support/mothers/` y una regla de ESLint por nivel de prueba. @DanielHaro28 revisó el texto de la decisión y de los Issues y lo aprobó sin cambios. Los dos PR se integraron sin otra revisión, por decisión suya (08-12) |
| Lecciones | La revisión encontró que el código no cumplía una decisión cerrada (D-42) que la documentación daba por hecha. Leer solo los documentos no alcanza: hay que comparar con el código. La IA no inventó lo que ARQ-03-API no fija, que es el presupuesto de las métricas y cómo llega el *correlation id* a la capa 2: lo dejó en #83 para proponerlo en `PENDIENTES.md`. Hubo dos límites del entorno: `gh` no tiene permiso para el tablero del proyecto (`read:project`), así que los Issues quedaron fuera de él, y la máquina no tiene identidad de Git configurada ni `lefthook` en el repo de la API |

### IA-229 · Aspectos de registro y métricas en la API (api #83, T-18) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 09-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`) |
| Prompt | Literal: «@Dave• faltan la arquitectura buena de pruebas + aspectos en el lado de la API». La IA preguntó el alcance y los dos puntos abiertos de #83; @DavidCR20 eligió hacer los cuatro Issues (#83 a #86) en orden, el presupuesto de 500 ms configurable (D-247), el *correlation id* agregado por el adaptador (D-248) y abrir los PR para revisión, sin integrarlos |
| Resultado | **Capa 2:** puertos `ILogger` e `IMetrics`, `Redactor` (mismas reglas que el de la app), `LoggingAspect` y `MetricsAspect`. **Capa 3:** `NestLogger` y `LoggerMetrics`, `RequestContext` sobre `AsyncLocalStorage` y `RequestContextInterceptor`. **Capa 4:** `AspectsModule` global con `UseCaseAspects`, que envuelve los diez casos de uso en el orden de ARQ-03-API §4 (Cache → Metrics → Logging); `METRICS_BUDGET_MS`; producción sin nivel `debug` (`logLevelsFor`). `RegisterUser` y `Login` no registran su entrada (SEC-WEB-06). **Pruebas (D-231):** `AspectsTestApi`, `LogAdaptersTestApi`, `AspectWiringTestApi`, `UseCaseLogHttpTestApi`, `RecordingLogger` y `RecordingMetrics`. **Documentos:** ARQ-03-API §4, D-247 y D-248, `DEPLOY.md`, `.env.example`, el diagrama de clases y la trazabilidad de SEC-WEB-06. **En la app**, un PR de documentos copia D-247 y D-248 a su `DECISIONES.md`, anota el cierre en `PENDIENTES.md` y pasa T-18 a T-21 a @DavidCR20 en `PLAN-ENTREGA.md` |
| Modificaciones del equipo | @DanielHaro28 revisó el PR y pidió tres cambios, que se hicieron: `MetricsAspect` protege sus medidas como `LoggingAspect` protege sus líneas (una métrica que falla no cambia la respuesta ni el error; dos pruebas nuevas), el comentario de `LeaderboardModule` dice qué queda bajo caché y qué se mide, y `AspectsModule` exporta el único `CLOCK` de la API. Las pruebas las escribió la IA y falta la revisión de una persona (D-59) |
| Lecciones | Una revisión con los subagentes de arquitectura y seguridad, antes de abrir el PR, encontró que las expresiones regulares del `Redactor` tardaban segundos con un texto de 50 kB y que la redacción corría aunque producción no escribiera la línea: un solo `PUT /v1/me/progress` podía bloquear la API (SEC-API-04). Se corrigió con repeticiones acotadas, un tope de 512 caracteres por texto, redacción solo si la línea se escribe y una prueba de tiempo. También pidió una prueba de que cada caso de uso quede envuelto: sin ella, quitar un aspecto de un módulo no rompía nada |

### IA-231 · Pruebas de integración de la API con la arquitectura de pruebas del curso (api #85, T-20) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 09-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`); la migración la hizo un subagente del mismo modelo con su propia base de prueba |
| Prompt | El mismo de IA-229, con el alcance que eligió @DavidCR20 (los cuatro Issues, en orden) |
| Resultado | **Testing API** (`test/support/api/`): `UserStoreTestApi`, `ProgressStoreTestApi`, `ProgressTransactionsTestApi`, `LevelStoreTestApi`, `LevelSeedTestApi`, `RankingStoreTestApi`, `HealthProbeTestApi` y `DataModelTestApi`, sobre `integration-database.ts`, que vacía la base al empezar cada prueba y la cierra al final. **Mothers:** métodos nuevos en `UserMother`, `ProgressMother`, `LevelMother` y `BestAttemptMother`, sin cambiar los que había. **Pruebas:** los 10 archivos de `test/integration/` migrados; 67 pruebas antes y después, con los mismos nombres e IDs, y en verde también en orden aleatorio (`--randomize`). **CI:** regla de ESLint que prohíbe `new Prisma…(` en `test/integration/**/*.spec.ts`. **Documentos:** ESTRATEGIA-PRUEBAS §5.1 |
| Modificaciones del equipo | @DanielHaro28 revisó el PR sin pedir cambios; solo pidió que, si crecen, `LevelStoreTestApi` y `ProgressTransactionsTestApi` separen las comprobaciones de la base de datos de las acciones. Las pruebas las reescribió la IA y falta la revisión de una persona (D-59) |
| Lecciones | Cada subagente necesitó su propia base de PostgreSQL: dos suites que vacían la misma base a la vez se rompen entre sí. También hizo falta una carpeta propia para los archivos de comparación de nombres; con una compartida, un subagente pisó la línea base del otro y tuvo que reconstruirla desde `git show HEAD:` |

### IA-232 · Pruebas e2e de la API con la arquitectura de pruebas del curso (api #86, T-21) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 09-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`); la migración la hicieron dos subagentes del mismo modelo, cada uno con su base de prueba y sus archivos |
| Prompt | El mismo de IA-229, con el alcance que eligió @DavidCR20 (los cuatro Issues, en orden) |
| Resultado | **Testing API por área HTTP** (`test/support/api/`): `AccountHttpTestApi`, `ProgressHttpTestApi`, `LeaderboardHttpTestApi`, `LevelsHttpTestApi` y `PlatformHttpTestApi`. Esconden `createTestApp`, `supertest`, los encabezados, el token y la base, y sus `then…` comprueban el estado, el cuerpo y el contrato. **Mothers:** métodos nuevos, sin cambiar los que había. **Pruebas:** los 12 archivos de `test/e2e/` anteriores migrados; 192 pruebas antes y después, con los mismos nombres e IDs (`API-*`, `SEC-*`, `E-COM-*`). Ahora se comprueba contra el contrato cada respuesta de una ruta que está en él, también las del *Arrange*: suma comprobaciones y no quita ninguna. Una prueba de *throttling* dependía de que la anterior hubiera llegado al límite; ahora llega sola en su *Arrange*. **CI:** regla de ESLint que prohíbe importar `supertest` o `createTestApp` en `test/e2e/**/*.spec.ts`. **Documentos:** ESTRATEGIA-PRUEBAS §5.1: los tres niveles quedan migrados |
| Modificaciones del equipo | @DanielHaro28 revisó el PR y propuso sacar a una base común lo que se repite en las cinco Testing APIs HTTP (constantes, `ProblemBody`, la firma de tokens y el ciclo `start`/`reset`/`close`); queda para un PR de refactorización aparte. Las pruebas las reescribió la IA y falta la revisión de una persona (D-59) |
| Lecciones | Unir la rama de integración con la de e2e chocó en `eslint.config.js`, donde las dos agregaban su regla en el mismo lugar, y la primera resolución dejó un bloque sin cerrar; lo detectó Prettier y se corrigió en el commit siguiente. Al migrar apareció una dependencia oculta entre pruebas (*throttling*) que el orden fijo de Jest escondía |

### IA-249 · Pruebas unitarias de la API con la arquitectura de pruebas del curso (api #84, T-19) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 09-12-2026 (era IA-230: ese número ya lo usaba HF-01 en la app, y IA-237 lo usa API-08) |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`); la migración se repartió en tres subagentes del mismo modelo, uno por grupo de módulos, sobre archivos separados |
| Prompt | El mismo de IA-229: «@Dave• faltan la arquitectura buena de pruebas + aspectos en el lado de la API», con el alcance que eligió @DavidCR20 (los cuatro Issues, en orden) |
| Resultado | **Testing API** (`test/support/api/`): `AuthTestApi`, `TokenTestApi`, `AuthGuardTestApi`, `HealthTestApi`, `CacheTestApi`, `LevelsTestApi`, `BundledLevelsTestApi`, `BundledLevelFilesTestApi`, `LevelValidationTestApi`, `ProgressTestApi`, `ProgressSchemaTestApi` y `LeaderboardTestApi`. **Mothers** (`test/support/mothers/`): `UserMother`, `LevelMother`, `ProgressMother` y `BestAttemptMother`. **Pruebas:** 23 archivos de `test/unit/` migrados; las funciones puras siguen directas (excepción de D-231). Antes y después: 467 pruebas unitarias con los mismos nombres e IDs, y la misma cobertura (99,2 % de líneas). **CI:** regla de ESLint que prohíbe `new …UseCase(` en `test/unit/**/*.spec.ts`. **Documentos:** ESTRATEGIA-PRUEBAS §4 (los nombres reales de los dobles) y §5.1, y `.claude/rules/tests.md` |
| Modificaciones del equipo | @DanielHaro28 revisó el PR sin pedir cambios; solo pidió vigilar que `ProgressTestApi` no crezca demasiado (dividirla en lectura y sincronización si hace falta). Las pruebas las reescribió la IA y falta la revisión de una persona (D-59) |
| Lecciones | Repartir por módulo con dueños fijos de cada Mother (`LevelMother` para niveles, `ProgressMother` y `BestAttemptMother` para progreso) evitó choques entre los subagentes en el mismo árbol. Para mantener un solo `when…` por prueba, lo que antes se ejecutaba dos veces en el *Act* (una sincronización anterior, una llamada que llena la caché) pasó a un `given…` que la Testing API corre antes. Contar las pruebas por archivo antes y después, y comparar la lista ordenada de nombres, fue la forma de demostrar que no se perdió ninguna |

### IA-252 · Login, registro y ranking con un token vencido (api #88, H-09) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Opus 5.5) |
| Prompt | «Toma los issues sin asignar» (api #88 entre ellos) |
| Resultado | 4 pruebas e2e: con un token vencido o con la firma alterada, `POST /v1/auth/login` responde 200 y `POST /v1/auth/register` 201, como sin cabecera (las versiones de la app anteriores a hexablock-app#287 lo mandan, D-237). `AccountHttpTestApi` manda en sus `POST` la cabecera `Authorization` de la prueba. El contrato dice en `getLeaderboard` que un token inválido o vencido se ignora, sin `me` y sin 401 (SEC-MOB-04), copiado a la app (`/paired-change`). La API no cambia |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Lo que un cliente viejo manda también es parte del contrato: una ruta pública debe ignorar un token que ya no sirve |

### IA-253 · Una base común para los Testing APIs HTTP (seguimiento de api #92, T-21) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Opus 5.5), con un subagente para el refactor |
| Prompt | Lo que se le prometió a @DanielHaro28 en la revisión de #92: una base común para los Testing APIs HTTP de `test/support/api/` |
| Resultado | `HttpTestApi`, la clase base abstracta de los 6 Testing APIs HTTP (cuenta, ranking, niveles, plataforma, progreso y registro de casos de uso). Reúne la app, la base de prueba, el verificador del contrato, la última respuesta, `thenTheAnswerIs`/`thenTheProblemIs`/`thenTheProblemCodeIs` y la cola de pasos `given…`. −406/+290 líneas, sin cambiar ninguna prueba. e2e 213/213 y unitarias como antes (las 4 de `deploy-script.spec.ts` fallan solo en Windows) Al integrarlo con `main` (10-12) se pasaron también a la base `WalletHttpTestApi`, que llegó con ECO-03, y el paso nuevo de ECO-04 en `LeaderboardHttpTestApi`. |
| Modificaciones del equipo | Revisión del diff de la clase base por @DavidCR20 antes de abrir el PR |
| Lecciones | Lo que no se repite igual (cómo cada API consigue sus tokens y arranca la app) se queda en cada Testing API: forzarlo a la base la haría más difícil de leer |

### IA-254 · OCP por variante en `progress` (api #93, 1/5) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`), como subagente en su propio *worktree* |
| Prompt | Subtarea 1 de 5 del Issue api #93 (PR apilados, D-137): quitar de `progress` los `switch`/`if` por variante con `IProgressVariantStrategy` y `ProgressVariantRegistry`, aplicar y registrar D-260 y D-261 (elegidas por @DavidCR20), y probar una 5.ª variante sintética |
| Resultado | **Dominio:** `IProgressVariantStrategy` (`sortKey`, `isPlausible`, `toBestAttemptColumns`, `acceptsAnyTopology`) con `HighScoreVariantStrategy` (Lines, Merge), `FitVariantStrategy` y `SortVariantStrategy`; `ProgressVariantRegistry` con `satisfies Record<GameId, …>`; `GameId` sale de la lista cerrada `GAME_IDS` (sin `HIGH_SCORE_GAMES` ni `LEVEL_GAMES`). `ProgressConsolidator` pasa a ser una clase con el registro, y `PlausibilityPolicy` recibe el registro en lugar de los topes (los topes van en las estrategias). **Caso de uso:** `SyncProgressUseCase` pide la estrategia de la variante para RN-COM-75 y para las columnas de `best_attempts`; sin `if` por `gameId`. **Capa 4:** el registro es el proveedor `PROGRESS_VARIANTS` de `ProgressModule`. **Pruebas:** unitarias de cada estrategia y del registro (incluida una que no compila si falta una variante, con `@ts-expect-error`), y una 5.ª variante sintética (`FifthVariantStrategy` en `test/support/`) que usan el consolidador, la política y la sincronización sin cambiar código. **Documentos:** D-260 y D-261 en `DECISIONES.md`, ARQ-03-API §3, §5 y §6, y los dos diagramas de clases Al integrarlo con `main` (10-12), las estrategias quedaron también debajo del resultado sin poderes de ECO-04 (RN-COM-116): el consolidador, la política y las columnas de `best_attempts` usan la estrategia para el resultado y para su `ranked`. |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | El Issue proponía centralizar RN-COM-75 en `levels`; eso obligaba a importar entre módulos, y el equipo prefirió repetir el rasgo en cada estrategia (D-260). Con `GameId` cerrado, la 5.ª variante de la prueba solo se puede simular con un *cast*: es la contracara de que el compilador exija registrar una variante real (D-261) |

### IA-255 · OCP por variante en `leaderboard` (api #93, 2/5) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`), como subagente en su propio *worktree* |
| Prompt | Subtarea 2 de 5 del Issue api #93 (PR apilados, D-137, sobre la rama del PR 1): quitar de `leaderboard` los `if` por variante de `RankingPolicies.for` y de `GetLeaderboardUseCase` (RN-COM-75) con un `RankingPolicyRegistry` por `GameId`, según D-260 y D-261, y probar una 5.ª variante sintética |
| Resultado | **Dominio:** `IRankingVariantStrategy` (`global`, `level?`, `acceptsAnyTopology`) y `RankingPolicyRegistry` (`for`, `policyFor`) en `ranking-policy-registry.ts`, con `satisfies Record<GameId, …>`; se conservan `EndlessRanking`, `LevelsGlobalRanking`, `FitLevelRanking` y `SortLevelRanking`, y `CriteriaRanking` se exporta para que una variante nueva defina su orden. Una variante sin ranking por nivel sigue respondiendo `ValidationError` con `not-allowed` en `/levelId`. **Casos de uso:** `GetLeaderboardPageUseCase` y `GetLeaderboardUseCase` reciben el registro; RN-COM-75 sale de `acceptsAnyTopology` y no de `gameId === 'hexa-sort'`; `leaderboard` no importa las estrategias de `progress`. **Capa 4:** el registro es el proveedor `RANKING_POLICIES` de `LeaderboardModule`. **Pruebas:** unitarias del registro (cada `GameId` con política global, solo Fit y Sort con política de nivel, `not-allowed` en Lines y Merge, solo Sort acepta `any`, una que no compila si falta una variante con `@ts-expect-error`), un nivel `any` de Hexa Fit que da 404, y una 5.ª variante sintética (`test/support/fifth-variant-ranking.ts`) que `GetLeaderboardUseCase` ordena sin cambiar código. **Documentos:** ARQ-03-API §3, §4, §5 y §6, y los dos diagramas de clases (sin decisiones nuevas) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Las políticas no guardan estado, así que el registro las crea una vez y las variantes las comparten, en lugar de crear una por petición como el Factory Method. Para que la 5.ª variante tenga un orden propio hubo que exportar `CriteriaRanking`, que antes era interna del archivo |

### IA-256 · OCP por variante en `levels` (api #93, 3/5) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`), como subagente en su propio *worktree* |
| Prompt | Subtarea 3 de 5 del Issue api #93 (PR apilados, D-137, sobre la rama del PR 2): quitar de `levels` los `if` por variante de `topologiesToDeliver` (RN-COM-75) y de `LevelValidator` (reglas estructurales) con un `LevelVariantRegistry` por `LevelGameId`, sacar el `@IsIn` de la consulta de una sola lista de variantes con niveles, según D-260 y D-261, y probar una 5.ª variante sintética |
| Resultado | **Dominio:** `ILevelVariantStrategy` (`acceptsAnyTopology`, `checkStructure`) con `FitLevelVariantStrategy` y `SortLevelVariantStrategy` en `level-variant-strategy.ts`, que llaman a las funciones de reglas que ya había (`checkFitStructure`, `checkSortStructure`), y `LevelVariantRegistry` (`for`) en `level-variant-registry.ts`, con `satisfies Record<LevelGameId, …>`. `LEVEL_GAME_IDS` (`as const`) es la lista de las variantes con niveles: de ella salen `LevelGameId` y el `@IsIn` de `ListLevelsQuery`. `topologiesToDeliver` recibe la estrategia y no el `gameId`. **Casos de uso:** `LevelValidator` y `ListLevelsUseCase` reciben el registro; `levels` no importa las estrategias de `progress` ni de `leaderboard`. **Capa 4:** el registro es el proveedor `LEVEL_VARIANTS` de `LevelsModule` y de `LevelsSeedModule`. Las respuestas HTTP, los códigos y los *pointers* no cambian. **Pruebas:** unitarias del registro (una estrategia por `LevelGameId`, solo Sort acepta `any`, cada estrategia aplica las reglas de su variante, una que no compila si falta una variante con `@ts-expect-error`), Fit pide solo la topología pedida, y una 5.ª variante sintética (`test/support/fifth-variant-level.ts`) que `LevelValidator` valida con su propia regla y `ListLevelsUseCase` entrega con la topología `any` sin cambiar código. **Documentos:** ARQ-03-API §3, §5 y §6, y `clases-dominio.puml` (sin decisiones nuevas) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | El esquema del contrato (`level.schema.json`) también nombra las variantes, así que la 5.ª variante de la prueba necesita un esquema de prueba que acepte su `gameId`: una variante real con niveles cambia también el contrato con `/paired-change`. `LevelGameId` no se deriva de `GameId` para no importar `progress` desde `levels` (D-260) |

### IA-257 · Arreglos de lógica de la API (api #93, 4/5) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`), como subagente en su propio *worktree* |
| Prompt | Subtarea 4 de 5 del Issue api #93 (PR apilados, D-137, sobre la rama del PR 3): los cinco hallazgos de lógica de la sección 2 del Issue: `saveBestAttempts` en bloque, `count(*) OVER()` en la página del ranking, sin el pre-check de `UpsertLevelUseCase`, la violación de FK de un usuario borrado con JWT vigente como 401 y `ScoreCaps` desde `AppConfig` |
| Resultado | **`progress`:** `saveBestAttempts` manda un solo `INSERT … ON CONFLICT (user_id, game_id, topology, level_id) DO UPDATE` parametrizado con `Prisma.sql`/`Prisma.join` (SEC-WEB-05), sin consulta si la lista está vacía, con la última fila si una clave se repite y cortes de 1000 filas; la fila se reemplaza tal cual, porque la consolidación ya eligió el mejor intento. `PrismaTransactionRunner` traduce la violación de clave foránea (`P2003`, o `P2010` con el `23503` de PostgreSQL en una consulta *raw*) a `UnauthorizedError(true)`: `401 unauthorized` con `WWW-Authenticate: Bearer error="invalid_token"`, como el guard. **`leaderboard`:** `page()` lee la página y el total en una consulta con `count(*) OVER ()`; una página vacía desde la primera posición es un ranking vacío y una que pasó del final cuenta el total aparte, así que el total sigue siendo correcto. **`levels`:** `UpsertLevelUseCase` ya no lee la versión antes de `update`; el repositorio la compara en la misma sentencia y responde 404 o 409 igual que antes. **Configuración:** `SCORE_CAP_HEXA_LINES`, `SCORE_CAP_HEXA_MERGE` y `SCORE_CAP_HEXA_SORT` (enteros de 1 a 2 147 483 647, por defecto los de `DEFAULT_SCORE_CAPS`) validados al arrancar como `METRICS_BUDGET_MS` (D-22, D-247); `ProgressModule` arma el registro con ellos. **Pruebas (D-231):** integración con PostgreSQL de varios niveles en un guardado, lista vacía, clave repetida, usuario inexistente y totales de página (vacía, en el final, pasada del final, global); unitarias de `UpsertLevelUseCase` sin lectura previa (el *fake* del repositorio ahora aplica la guarda como el adaptador) y de la configuración (valores por defecto, valores propios, 0, negativos, decimales, texto y fuera de rango); e2e del usuario borrado con token vigente (401 con la forma del problema), del mejor intento que se conserva al sincronizar varios niveles y de un tope configurado. **Documentos:** ARQ-04-API §3, §4 y §5, ARQ-03-API (errores y patrones) y `DEPLOY.md` §3 (sin decisiones nuevas) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Con el adaptador de PostgreSQL de Prisma 7, una violación de clave foránea llega como `P2003` en una consulta tipada, pero como `P2010` con el código de PostgreSQL adentro en una *raw*; hubo que probarlo contra la base antes de escribir la traducción. Un `ON CONFLICT DO UPDATE` falla si la misma fila aparece dos veces en una sentencia, cosa que los *upserts* uno por uno toleraban |

### IA-258 · Limpiezas de código de la API (api #93, 5/5) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (CLI) con Claude Opus 5.5 (`claude-opus-5-5`), como subagente en su propio *worktree* |
| Prompt | Subtarea 5 de 5 del Issue api #93 (PR apilados, D-137, sobre la rama del PR 4): los hallazgos de limpieza de la sección 3 del Issue, sin cambiar el comportamiento: confirmar que RN-COM-75 ya no se repite por `gameId` (D-260), un solo helper del escape RFC 6901, el comentario de `AuthController`, un `Map` en lugar de `find` en un bucle de `fit-level-rules`, cortar el bucle de `ContractSchemaValidator` al llegar a `MAX_ERRORS` y quitar los `.gitkeep` sobrantes |
| Resultado | **RN-COM-75:** sin cambios; en `src/` ninguna rama pregunta por `'hexa-sort'` para aceptar `any`, lo resuelve `acceptsAnyTopology` de cada estrategia (D-260). **`common/domain/json-pointer.ts`:** `escapeJsonPointerToken` (`~` → `~0` antes de `/` → `~1`) y `jsonPointer(...segments)`, usados por `fit-level-rules.ts` y `contract-schema-validator.ts` en lugar de sus dos copias; ESLint ya permitía que `levels/domain` importe `common/domain`. **`fit-level-rules.ts`:** la primera pieza de cada `id` sale de un `Map` armado una vez, con la misma semántica que el `find`. **`ContractSchemaValidator.check`:** sale del bucle al reunir 50 problemas, después de quitar los repetidos, así que devuelve los mismos 50 y en el mismo orden que el `.slice` de antes. **`AuthController`:** el comentario dice que registro e inicio de sesión son las rutas públicas de este controlador. **`.gitkeep`:** se quitaron los 8 de `levels` y `progress` (`application`, `domain`, `infrastructure` y `presentation`), todas carpetas con archivos. **Pruebas (D-231):** unitarias del helper (orden del escape, token sin cambios, segmentos con números, raíz vacía, segmento vacío) y, con la Testing API de `progress-schema`, que un cuerpo con 60 campos no permitidos da exactamente los 50 primeros en orden y que el nombre de un campo con `~` y `/` sale escapado. Sin documentos ni decisiones nuevas |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Ajv ya escapa `instancePath`; solo el nombre de propiedad que viene en `params` (`required`, `additionalProperties`) necesita el helper. El corte en `MAX_ERRORS` tiene que ir después del filtro de repetidos para que la salida sea la misma que con `.slice` |

### IA-259 · Módulos de poderes, miel, tienda y modificadores — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`), con dos subagentes para la arquitectura y los requisitos |
| Prompt | Paráfrasis fiel de @DavidCR20: «Monta el prototipo en el repo y crea los módulos de todo esto (economía, tienda, poderes, modificadores, el quinto juego), súper detallados, guiándote por cómo están escritas las reglas, la arquitectura y las capas, para que sirvan de instrucción a los agentes y al equipo. Completa los documentos que ya existen. Todo está aprobado menos el quinto juego, que queda abierto para que Daniel y Diana opinen. Haz un README con el plan y divide los issues entre los tres» |
| Resultado | Reglas nuevas `02-RN-ECONOMIA`, `02-RN-TIENDA` (compartidas), `02-RN-PODERES`, `02-RN-MODIFICADORES` y el §14/§15 de cada variante, con ejemplos verificados con `tools/reference-sim/`; D-262 a D-271 cerradas y D-272, D-273 abiertas; ARQ-00 a ARQ-04, `EXTENSIBILITY.md` §5 a §8, requisitos, historias y trazabilidad; plan, quinto juego y prototipo en `docs/plan/poderes-y-miel/`; `.claude/rules/powers-economy.md`. En la API, ECO-03, ECO-04 y pruebas pendientes (`it.todo`) para los ejemplos compartidos |
| Modificaciones del equipo | @DavidCR20 decidió en la sesión: la cartera vive en el servidor (no solo en el teléfono, para no perderla al cambiar de teléfono), el servidor calcula la miel ganada, una partida con poderes no cuenta para el ranking, todo antes del 14-12, y Derretir en vez de la Pista de Fit, porque la Pista mostraba la solución (RN-HF-13). Falta la revisión de @DanielHaro28 y @dicpc |
| Lecciones | Los poderes «sin efecto en el tablero» (Ojo, Reloj) chocaban con «un poder es un movimiento con historial»: se resolvió con RN-POD-03 y `PowerSpec.changesBoard`. El CI de la API exige una prueba por ejemplo compartido, así que los ejemplos nuevos necesitan `it.todo` hasta su Issue |

### IA-260 · ECO-01 (1/2): tipos y puertos de la miel en la capa 2 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`), con un subagente (Sonnet) como revisor de arquitectura |
| Prompt | Paráfrasis fiel de @DavidCR20: «Arranca con el primer PR de ECO-01 (tipos y puertos de la miel). Procede con lo recomendado siempre que no rompa nada, no afecte el funcionamiento de la app, respete las reglas del repo y no deje deuda técnica: respeta la arquitectura y construye capa por capa» |
| Resultado | ECO-01 (#316), PR 1 de 2, solo capa 2: `EconomyConfig` (`LevelReward`, `RecordReward`, logros), `RewardPolicy` → `Earnings`, `ShopCatalog` y `ShopItem`, `SpendEntry`, `Wallet` y `WalletSnapshot`; puertos `ISpendLedgerRepository`, `IWalletSnapshotRepository`, `IEconomyConfig` e `IShopCatalog`. Mothers `EconomyMother`, `ShopMother` y `SpendEntryMother`, y `LevelMother` con su sección `variant`. Pruebas de E-ECO-1, 2, 4 y 5 y de las reglas que no cubren (RN-ECO-11, 14, 20 a 22, 31, 32, RN-TND-02, 03, RN-POD-10, 11, D-274). Decisión D-274 en los dos repos; ARQ-03, ESTRATEGIA-PRUEBAS §5.1 y trazabilidad al día |
| Modificaciones del equipo | @DavidCR20 eligió la opción A de D-274 (la configuración nombra el campo del nivel, `goals` en Sort) frente a una función por variante o cambiar la tabla de D-262. @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | El plan no había visto que el progreso guardado no sabe cuántas metas tiene un nivel de Sort: apareció al leer `LevelAttempt` antes de programar, y se decidió (D-274) en vez de improvisar. La IA escribió el código antes que las pruebas, al revés de `/implement-story`: se compensó rompiendo el código a propósito (tres mutaciones) para comprobar que las pruebas fallan por la razón esperada. El revisor de arquitectura pidió renombrar el resultado a `Earnings` (se confundía con la configuración), sacar un nombre de variante de un comentario de la capa 2 y probar `WalletSnapshot` |

### IA-262 · ECO-01 (2/3): archivos de economía y tienda, y la miel en Drift — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`) |
| Prompt | Paráfrasis fiel de @DavidCR20: «Continúa con mis tareas, respetando todo lo que te dije antes (arquitectura, capas, calidad, reglas del repo, sin deuda técnica), sin esperar mi revisión, hasta ir terminando; después dime cómo probarlo en el teléfono» |
| Resultado | ECO-01 (#316), PR 2 de 3: `app/assets/economy/economy.json` y `app/assets/shop/catalog.json` con las tablas de RN-ECO-11, 14, RN-POD-10, RN-PODERES §5 y el catálogo inicial de RN-TND; `EconomyConfigMapper`, `ShopCatalogMapper`, `AssetEconomyConfig` y `AssetShopCatalog`; Drift versión 3 con `spend_entries` y `wallet_snapshot`, su migración y `DriftSpendLedgerRepository` y `DriftWalletSnapshotRepository`. Pruebas con `EconomyFilesTestApi` (los archivos reales, E-ECO-1 con el `economy.json` que viaja) y `WalletStorageTestApi` (Drift en memoria), y la migración desde la versión 2. Corrige el ejemplo compartido E-ECO-2 |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59) y confirmó la corrección de E-ECO-2 al integrar el PR |
| Lecciones | Probar E-ECO-1 con la configuración real mostró que el récord de 12 850 en Lines también regala una Bomba (RN-ECO-14), y que E-ECO-2 usaba con ese perfil una Bomba «pagando su precio», cuando RN-POD-11 gasta primero el inventario. Se corrigió el ejemplo sin cambiar sus números (dos Bombas: la del regalo y una pagada). La historia pasó de 2 a 3 PR para que cada uno se pueda revisar (D-137) |

### IA-265 · ECO-03 (1/2): el dominio de la cartera en la API y su contrato — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`, con un subagente para el port a TypeScript) |
| Prompt | Paráfrasis fiel de @DavidCR20: «Continúa con mis tareas, respetando todo lo que te dije antes (arquitectura, capas, calidad, reglas del repo, sin deuda técnica), sin esperar mi revisión, hasta ir terminando; después dime cómo probarlo en el teléfono» |
| Resultado | hexablock-api #103, PR 1 de 2: módulo `wallet` (dominio): `rewardOf` (port de `RewardPolicy`), `Wallet.of`, `validateSpends` (RN-ECO-33, RN-TND-03, 04, 12, 13) y los lectores de `economy.json` y `catalog.json`, copiados en `prisma/seed/`. Pruebas de E-ECO-1 a 5 y E-TND-1 a 3 (se borró `pending-examples.spec.ts`). Contrato: `GET /v1/me/wallet` y `POST /v1/me/wallet/spends` con `wallet.schema.json` y sus ejemplos. En la app, la copia del contrato y `check_shared.py` compara también las copias de la economía y del catálogo. D-277 |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59), el contrato de cartera y D-277 al integrar el PR |
| Lecciones | El port se comparó línea a línea con el `RewardPolicy` de Dart: los mismos casos, el mismo orden de logros y el mismo error si la configuración no coincide con el progreso. Al validar los gastos se encontró que 02-RN-TIENDA decía que la compra de un artículo desconocido «queda pendiente» y RN-ECO-33 que se rechaza: D-277 deja una sola respuesta. RF-111 decía que el servidor valida con el saldo, y RN-ECO-32 dice que no: se corrigió la frase |

### IA-266 · ECO-03 (2/2): la cartera en Prisma, los endpoints y sus pruebas — API

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`, con un subagente para el PR 2) |
| Prompt | La misma instrucción de @DavidCR20 que IA-265 («Continúa con mis tareas, respetando todo lo que te dije antes (arquitectura, capas, calidad, reglas del repo, sin deuda técnica)…»); el agente principal delegó el PR 2 de ECO-03 con el módulo `progress` como modelo |
| Resultado | hexablock-api #103, PR 2 de 2 (cierra el Issue): tabla `spend_entries` (migración `20261210215545_add_spend_entries`, ARQ-04-API §7); `GetWalletUseCase` y `RecordSpendsUseCase` con `WalletCalculator`, los puertos `ISpendHistory`, `ISpendTransactionRunner` (bloquea la fila del usuario con `FOR UPDATE`), `IEconomySource` e `ISpendSchemaChecker`, y `ILevelCatalog.findDetailsByIds` (el `order` y la sección `variant` de los niveles jugados, D-274); `GET /v1/me/wallet` y `POST /v1/me/wallet/spends` con sus aspectos (`RecordSpends` se mide). Pruebas: unitarias de los dos casos de uso y del esquema (`WalletTestApi`, `SpendSchemaTestApi`), integración del historial y del bloqueo (`SpendStoreTestApi`) y e2e (`WalletHttpTestApi`: E-ECO-2, E-TND-3, lote repetido, otro usuario, 401 y 400) |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | La primera prueba de concurrencia (tres lotes a la vez) pasaba también sin el `FOR UPDATE`: las transacciones eran tan cortas que nunca se cruzaban. Se reemplazó por una que deja al primer lote esperando después de leer hasta que el segundo termina o espera un bloqueo, y se comprobó que falla si se quita el bloqueo. La columna `created_at` guarda milisegundos, así que la API responde `…T15:00:00.000Z` aunque el ejemplo del contrato diga `…T15:00:00Z`: es el mismo instante y las pruebas e2e comparan instantes |

### IA-268 · T-29: los modificadores de los niveles en el validador de la API — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`), en un subagente |
| Prompt | Paráfrasis fiel de @DavidCR20: «Continúa con mis tareas, respetando todo lo que te dije antes (arquitectura, capas, calidad, reglas del repo, sin deuda técnica), sin esperar mi revisión, hasta ir terminando; después dime cómo probarlo en el teléfono» |
| Resultado | hexablock-api #102: el dominio del módulo `levels` valida los modificadores. Hexa Sort (RN-HS-13): `wasps`, `honeyCells` y `covered` dentro del tablero y sin repetir celda, la avispa sobre una pila inicial, la celda de miel y el panal sin pila, y una celda vacía sin contar los panales (`rn-hs-13-*`). Hexa Fit (RN-HF-14): (a) y (d) sin las piezas de sobra, una pieza de sobra sin celdas en la solución (`rn-hf-14-d`), una pieza `noRotate` en su orientación inicial (`rn-hf-14-h`, con `isTranslationOf`), (i) y `anchored` con `spare` (`rn-hf-14-anchored-spare`). Contrato: `level.schema.json` gana los campos opcionales (n de 1 a 3, nada con la topología `any`) y `check_contracts.py` prueba copias de los ejemplos con modificadores; en la app, solo la copia del contrato. Pruebas con `describe` RN-HS-13, RN-HF-14 y E-HF-7 |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Los documentos no fijaban la forma JSON de cada modificador: se eligió `{ cell, goals }` para avispas y panales (como `initialStacks`), una lista de celdas para las de miel y booleanos en cada pieza; HS-07 y HF-08 deben leer esos nombres. La regla (h) no necesita girar formas, solo trasladarlas, así que la valida también la API; en triángulos un desplazamiento impar cambia ▲ por ▼ y es un giro (RN-TRI-07), y sin una prueba para eso se habría aceptado |

### IA-271 · ECO-04: el ranking solo cuenta partidas sin poderes — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Opus 5.5, `claude-opus-5-5`) |
| Prompt | Paráfrasis fiel de @DavidCR20: «Continúa con mis tareas, respetando todo lo que te dije antes (arquitectura, capas, calidad, reglas del repo, sin deuda técnica), sin esperar mi revisión, hasta ir terminando; después dime cómo probarlo en el teléfono» |
| Resultado | hexablock-api #104: el progreso guarda aparte el resultado sin poderes (RN-COM-116) y los rankings leen solo ese (RN-COM-100). Contrato: cada sección de `progress.schema.json` puede traer `ranked` (`{ best? }` en un récord, `{ levels }` en una sección por niveles); si no lo trae, sus resultados son también los sin poderes, así que una app sin poderes sigue funcionando y contando para el ranking, y el servidor lo deja fuera cuando es igual a los resultados. Ejemplos `ranked.progress-update.json` y `lines-ranked.progress.json`; `check_contracts.py` consolida también `ranked`. Dominio: `RankedResults` y `ProgressConsolidator` (E-COM-2 y E-COM-3 siguen pasando). Prisma: columnas `ranked_*` en `best_attempts` y la migración `20261210224146_ranked_results`, que copia los récords y mejores intentos guardados como resultados sin poderes. 30 pruebas nuevas (14 unitarias, 8 de integración y 8 e2e). En la app, solo la copia del contrato; leer `ranked` es ECO-05 |
| Modificaciones del equipo | @DavidCR20 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | La app actual rechaza una sección con una clave de más (`ProgressMapper` exige dos claves), así que agregar `ranked` siempre en la respuesta la habría roto: por eso el servidor lo deja fuera cuando es igual a los resultados, y una sección sin `ranked` quiere decir «todo sin poderes», que es justo lo que pasaba antes de los poderes. Con esa misma lectura la migración no necesita tocar el JSON de `progress` |

### IA-278 · Modificadores de Hexa Sort y niveles 11 a 15 (HS-07) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 11-12-2026 |
| Herramienta | Codex, GPT-6.2, con GPT-6.1 Terra para ejecutar las pruebas y subagentes para la revisión de arquitectura y seguridad |
| Prompt | «/Implement-story HS-07, cuando ejecutes las pruebas hazlo con un sub agente modelo 6.1 terra para gastar menos tokens». Después aprobó el plan con «Ok». |
| Resultado | Issue #322. Huecos, avispas, celdas de miel y panales tapados en Hexa Sort, validados al cargar el nivel. El códec guarda los contadores y lee las versiones 1 y 2. La pantalla muestra los avisos en es y en, incluidos con movimiento reducido. El simulador comprobó los niveles 11 a 15. Se añadieron pruebas del dominio, de la pantalla, del validador y del códec. Se copiaron los niveles al seed de la API y se actualizaron las pruebas de publicación del catálogo. |
| Modificaciones del equipo | El usuario aprobó el plan sobre la rama de los poderes de Sort, confirmó que revisó las pruebas e indicó 1 hora real. |
| Lecciones | Las revisiones detectaron que el modo de movimiento reducido podía comprimir avisos hasta volverlos ilegibles y que un guardado dañado podía omitir del tablero una celda de miel. Se mantuvo el tiempo de lectura por aviso y se verificó la forma del tablero al decodificar. |

### IA-279 · HF-08: modificadores de Hexa Fit y niveles 16 a 18 — compartido

| Campo | Contenido |
|---|---|
| Fecha | 10-12-2026 |
| Herramienta | Claude Code (Claude Sonnet 5.5, `claude-sonnet-5-5`) |
| Prompt | Paráfrasis fiel de @dicpc: «/implement-story HF-08», con este contexto: leer el plan de poderes y miel y las reglas de los modificadores; en el dominio, pieza anclada, piezas de sobra y pieza sin giro, sin sobrescribir `playTurn` y guardadas en el códec; el nivel las declara y uno sin solución se rechaza; niveles 16 a 18, uno por modificador, verificados con `levelcheck.py` y agregados al catálogo, sin fusionarlos antes de T-29; en pantalla, los íconos de la maqueta y textos en es y en; pruebas de E-HF-7 y una por regla. Después aprobó el plan y la instalación de `jsonschema` |
| Resultado | HF-08 (#328). Dominio: `FitModifier` en `FitPiece`, validaciones de RN-HF-14 en `FitLevelBuilder`, las ancladas puestas al empezar y las reglas que rechazan lo que cada modificador prohíbe. Mapper y códec con `anchored`, `spare` y `noRotate` opcionales; las partidas guardadas de antes se leen igual. `levelkit.py` y `levelcheck.py` entienden los modificadores y `levelgen.py --modifiers` genera `fit-hex-016` a `018`; catálogo y `tools/variants.json` a 18. Pantalla: íconos de ancla, candado y pieza de sobra en `app/assets/modifiers/`, un aviso por modificador y textos en es y en. Pruebas de E-HF-7, que sale de `tool/examples_pending.txt`, y de RN-HF-100 a 102, RN-HF-14 y RN-MOD-04. Revisión con los subagentes `architecture-reviewer` y `security-reviewer`: sin bloqueantes en el código; el único era el esquema del contrato, resuelto al fusionarse T-29. Se abrió un pendiente sobre el umbral de movimientos en niveles con pieza anclada o de sobra. En `hexablock-api` (PR pareado): copia de los niveles 16 a 18 en `prisma/seed/levels/hexa-fit/` y pruebas que ahora cuentan 28 niveles en vez de 25, más los dos documentos que citaban el número; el CI de la app lo exigía porque compara las dos copias |
| Modificaciones del equipo | @dicpc aprobó el plan antes de escribir código, revisó las pruebas escritas por la IA (D-59) y confirmó los niveles 16 a 18 con su curva de dificultad al integrar el PR |
| Lecciones | La IA decidió sola que, en `levelcheck.py`, el esfuerzo de búsqueda deje de tener que crecer en el nivel 16: son niveles que enseñan algo nuevo, pero la curva la tiene que confirmar el equipo. Hasta que se fusionó T-29, los niveles solo se pudieron verificar con una copia temporal del esquema con los campos nuevos, que se restauró sin commit. El CI también falló dos veces por una carrera de ramas: el ID IA-273 lo tomó otra persona en `main` mientras tanto y hubo que renumerar, y la rama de la API quedó atrás de su `main`; se resolvió trayendo `main` a las dos ramas |

### IA-317 · Siete avatares más y miniaturas en la tienda — compartido

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Claude Code, Claude Sonnet 5.5 (`claude-sonnet-5-5`) |
| Prompt | «Agregue los svg de los avatars y nuevos avatars. Los avatars deberian mostrarse en miniatura al lado izquierdo de cada tarjeta en la tienda, Al igual que los iconos de los poderes», con la carpeta de los diez SVG. Después, «40 y 60» y «Sí, los dos repos» como respuesta a las preguntas. |
| Resultado | Sin Issue propio: es un cambio sobre TND-01 y TND-02. En la app, los diez dibujos en `app/assets/avatars/`, siete artículos nuevos en el catálogo, la miniatura de avatares, poderes y paquetes en la tienda y sus pruebas. En la API, la copia del catálogo. D-291 y RN-TND-02 en los dos repos. |
| Modificaciones del equipo | @dicpc entregó los dibujos, pidió las miniaturas, eligió los precios, revisó las pruebas escritas por la IA (D-59) y verificó los avatares en la app |
| Lecciones | Con la miniatura, el precio se salía de la tarjeta en un ancho angosto; las pruebas de la pantalla lo detectaron y se corrigió. El avatar de Ajustes se recoloreaba con el tema Noche y el diseño pide no hacerlo: se quitó. |

### IA-319 · CORS configurable para Flutter Web (WEB-02) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium), con subagentes de pruebas, revisión de arquitectura y revisión de seguridad |
| Prompt | «Implementar story WEB-02 en API, como el skill, los sub agentes de seguridad y arquitectura de modelo hydrogen medium, tambien el de las pruebas hydrogen, me asignas el issue. recuerda DRY, SOLID.» y «Ok vamos» |
| Resultado | Issue `hexablock-api#116` asignado, ramas `feat/web-02-cors-origins` en ambos repos. En `hexablock-api`: módulo puro `src/common/config/cors-config.ts` (`parseCorsAllowedOrigins`, `buildCorsOptions`), integración en `src/common/config/app-config.ts` (`corsAllowedOrigins`) y `src/app.setup.ts` (`app.enableCors` solo si hay orígenes configurados, métodos `GET, POST, PUT`, cabeceras `Authorization, Content-Type`, `exposedHeaders: ['Retry-After']`, `credentials: false`, `OPTIONS` sin token), documentación en `.env.example`, `ops/docker-compose.yml` (`CORS_ALLOWED_ORIGINS`), `docs/ops/DEPLOY.md`, `docs/requirements/05-TRAZABILIDAD.md` (`RF-91`) y `docs/security/SECURITY-BASELINE.md` (`SEC-API-08`). Pruebas TDD: `test/unit/common/config/app-config.spec.ts`, `test/unit/ops/deploy-config.spec.ts`, `test/support/api/cors-http.test-api.ts` y `test/e2e/cors.spec.ts` (19 pruebas E2E cubriendo preflight, 200, 401, 429 con `Retry-After`, orígenes rechazados, lista vacía, sin `Origin` y `ConfigError`). En `hexablock-app`: actualización pareada de `docs/security/SECURITY-BASELINE.md` (`SEC-API-08`). |
| Modificaciones del equipo | El usuario aprobó el plan (incluido el PR pareado en `hexablock-app` para `SECURITY-BASELINE.md`). @DanielHaro28 revisó las pruebas escritas por la IA (D-59). Queda verificar el preflight en vivo tras desplegar en EC2. |
| Lecciones | Las pruebas unitarias detectaron que el mensaje de error de `CORS_ALLOWED_ORIGINS` contenía el ejemplo literal `http://localhost`, haciendo fallar la aserción de no reflejar el valor inválido (CWE-209); se reescribió en términos genéricos. La revisión de arquitectura señaló el alias duplicado `RuntimeEnv` / `NodeEnv`, que se unificó en `app-config.ts`. |

### IA-325 · Diagramas D2 de la API — solo API

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Codex (GPT-6) |
| Prompt | Documentar las cuatro capas como en APP, con un diagrama ampliable de clases y miembros y otro de arquitectura con las clases y las dependencias externas. Separar las líneas, agilizar el visor y disponer las capas en círculos concéntricos con una caja por clase. |
| Resultado | Generador a partir de TypeScript, fuentes D2, SVG y visor local en `docs/diagrams/d2/`, con enlaces desde el README. |
| Modificaciones del equipo | @DanielHaro28 revisó los diagramas D2 generados y el visor antes de fusionar el PR |
| Lecciones | Las conexiones externas se mantienen a mano. El visor agrupa los cambios de zoom por fotograma. El trazado ELK y la selección de conexiones evitan cruces en el diagrama de clases. |

### IA-329 · Descarga concurrente de niveles y preservación de recompensas al actualizar el catálogo (#119) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium), con subagentes de pruebas, revisión de arquitectura y revisión de seguridad |
| Prompt | «Implementar story #119, como el skill, los sub agentes de seguridad y arquitectura de modelo hydrogen medium, tambien el de las pruebas hydrogen, me asignas el issue. recuerda DRY, SOLID.» y «B, ok» |
| Resultado | Issue `hexablock-api#119` asignado a `@DanielHaro28`, rama `fix/119-concurrent-levels-and-rewards`. Migración `20261213220000_concurrent_level_cursor_and_entitlements` en `prisma/schema.prisma` (`levels.change_xid` tipo `xid8` con trigger `BEFORE UPDATE` y tabla `user_level_entitlements`). En `levels`: cursor compuesto `(change_xid, change_seq)` retrocompatible con cursores legados (`level-cursor.ts`), filtrado por `change_xid < pg_snapshot_xmin(pg_current_snapshot())` en `PrismaLevelRepository.listChangedAfter`, helper `level-variant-fields.ts` reutilizado por `PrismaLevelCatalog` y snapshot atómico de derechos previos en `PrismaLevelRepository.update` (cubre API y semilla). En `progress`: bloqueo compartido `FOR SHARE` por nivel (`lockLevels`) en `SyncProgressUseCase` / `PrismaTransactionRunner` para serializar la captura de derechos frente a actualizaciones concurrentes del catálogo. En `wallet`: puerto `IRewardSnapshotReader`, adaptador `PrismaRewardSnapshotReader` con transacción `REPEATABLE READ`, integración en `WalletCalculator` y `rewardOf` para conservar el máximo de campos económicos positivos y logros (`orders`). Pruebas TDD: `test/unit/modules/levels/level-cursor.spec.ts`, `test/unit/modules/wallet/reward-policy.spec.ts`, `test/integration/levels/prisma-level-repository.spec.ts` (concurrencia con dos conexiones en orden inverso), `test/integration/wallet/catalog-reward-concurrency.spec.ts` (concurrencia sync/catálogo y lectura `REPEATABLE READ`) y `test/e2e/catalog-rewards.spec.ts` (cambios de metas y orden por API y semilla). Documentación en `docs/architecture/ARQ-04-API-DATOS.md` (incluyendo procedimiento de resincronización) y `docs/requirements/05-TRAZABILIDAD.md`. |
| Modificaciones del equipo | El usuario eligió la opción B (conservar derechos adquiridos por perfil en `user_level_entitlements` en lugar de congelar campos económicos publicados) y aprobó el plan de implementación. @DanielHaro28 revisó las pruebas escritas por la IA (D-59). |
| Lecciones | Al correr `npm test` en TDD se detectó que la prueba unitaria generada por el subagente usaba `2^63` como límite superior de `xid8`, cuando `xid8` en PostgreSQL es un entero sin signo de 64 bits (`2^64 - 1`); se corrigió la aserción. La revisión de arquitectura detectó que `ARQ-04-API-DATOS.md` aún describía `PUT /v1/levels/{id}` sin `SELECT ... FOR UPDATE` y omitía `levelEntitlements` en `User`; se actualizó antes del PR. La revisión del PR #123 detectó además sección `'any'` inválida en el progreso de `catalog-rewards.spec.ts` (debía omitirse para usar `'hex'`), falta de bloqueo compartido `FOR SHARE` sobre `levels` durante `SyncProgressUseCase` y lectura no atómica de `entitlements` + `levels` en `WalletCalculator`; se corrigieron los tres puntos y se añadieron pruebas de integración de concurrencia. |

### IA-330 · Coherencia de ranking, límites int32/lote de progreso y gastos de cuentas eliminadas (#120) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium), con subagentes de pruebas, revisión de arquitectura y revisión de seguridad (Gemini Flash) |
| Prompt | «Implementar story #120, como el skill, los sub agentes de seguridad y arquitectura de modelo hydrogen medium, tambien el de las pruebas hydrogen, me asignas el issue. recuerda DRY, SOLID.» y «Ok» |
| Resultado | Issue `hexablock-api#120` asignado, rama `fix/120-progress-ranking-wallet-limits`. Contratos (`docs/contracts/schemas/level.schema.json`, `progress.schema.json`): cotas `int32` (`2147483647`) en `version`, `starThresholds`, `score`, `timeMs` y `moves`, y separación del límite de lote (`batchLevelsLimit`, 1 000 por sección en `progressUpdate`) del histórico (`gameProgress`/`allProgress`). Dominio y aplicación (`src/modules/progress/`): comparador único `src/modules/progress/domain/result-comparison.ts` compartido entre `ProgressConsolidator` y `RankedResults.inconsistentResults`, `MAX_INT32` en `progress-variant-strategy.ts` y validación en `SyncProgressUseCase` antes de la transacción. Cartera (`src/modules/wallet/infrastructure/prisma-spend-transaction-runner.ts`): `lockUser` verifica fila existente y lanza `UnauthorizedError(true)` (401 `invalid_token`). Pruebas TDD en `test/unit/`, `test/integration/wallet/` y `test/e2e/` (`progress-sync`, `progress-read`, `level-admin`, `wallet`). |
| Modificaciones del equipo | El usuario aprobó el plan (opción A de `batchLevelsLimit` y preparar el cambio de contrato aquí para luego emparejarlo con `hexablock-app`). @DanielHaro28 revisó las pruebas escritas por la IA (D-59). Queda pendiente la ejecución de integración/E2E contra PostgreSQL en CI (no había Docker/PostgreSQL local). |
| Lecciones | Ejecutar `RankedResults.inconsistentResults` antes de `PlausibilityPolicy` ocultaba `ImplausibleResultError` cuando un resultado `ranked` superaba simultáneamente el tope de la variante y el récord general; se ordenó después de `isPlausible` y antes del catálogo y la transacción. Las revisiones de seguridad y arquitectura señalaron usar `Object.hasOwn` en `RankedResults` y proteger `Date.parse` contra `NaN` en `result-comparison.ts`, ambos aplicados. |

### IA-331 · Clean Architecture: corregir saltos de capa en tienda y semilla, desacoplar dominio y reforzar límites en CI (api #121) — solo API

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium), con subagentes `architecture-reviewer`, `security-reviewer` y revisor de pruebas (`tests.md`) |
| Prompt | «Implementar story #121, como el skill, los sub agentes de seguridad y arquitectura de modelo hydrogen medium, tambien el de las pruebas hydrogen, me asignas el issue. recuerda DRY, SOLID.» y «Ya el PR de 119 esta ahi coordina.» |
| Resultado | Issue `hexablock-api#121` asignado a `@DanielHaro28`, rama `refactor/121-clean-architecture-boundaries` desde `main` (`5c1d0f4`). **Tienda y economía:** invariantes puras RN-TND-04 en `validateShopCatalog` (`wallet/domain/shop.ts`), puerto `IEconomyFileReader` y coordinador `LoadEconomyUseCase` en `application/`, mappers JSON (`economy-json-mapper.ts`, `shop-json-mapper.ts`) y `FileEconomySource` en `infrastructure/`, cableado en `WalletModule`. **Semilla:** `SeedConsoleAdapter` en `levels/presentation/` invoca `PUBLISH_BUNDLED_LEVELS` decorado y `src/seed.ts` conserva solo el ciclo de vida. **Aislamiento:** `ILevelCursorCodec` / `Base64LevelCursorCodec` (aísla `Buffer` y `bigint` de `LevelCursor`); `IPasswordHasher.verifyDummy` / `Argon2PasswordHasher` (aísla `node:crypto` de `LoginUseCase`). **Presentación y contratos:** opciones y salidas expuestas desde `application/` (`level-options.ts`, `progress-options.ts`, `leaderboard-options.ts`, `SyncProgressOutput`, `Role` en `token-verifier.ts`) y eliminación de topologías duplicadas en `list-levels.query.ts`. **Desacoplamiento y DRY/SOLID:** `IProgressVariantStrategy.metricsOf` (`ResultMetrics` sin columnas SQL), `toLeaderboardEntry` en `leaderboard/application/leaderboard-entry.ts`, `RANKING_TIE_BREAKERS` compartido entre `CriteriaRanking.compare` y `PrismaBestAttemptReader`, y `DomainIssue` (sin JSON Pointers en dominio) convertido con `toFieldErrors` (`src/common/application/json-pointer.ts`). **CI y documentación:** reglas ampliadas en `eslint.config.js` (`node:*`/`Buffer` en dominio, `@nestjs/*`/`node:*` en aplicación, Prisma/repositorios/dominio de módulo en presentación), `docs/diagrams/capas.mmd` y `docs/architecture/ARQ-03-API-DETALLE.md`. **Pruebas:** `eslint-boundaries.spec.ts` (pruebas negativas), `EconomyLoaderTestApi` + `load-economy.use-case.spec.ts`, `SeedConsoleTestApi` + `seed-console.adapter.spec.ts`, caso de desempate en `prisma-best-attempt-reader.spec.ts` y aserción de `/levelId` `not-allowed` en `get-leaderboard.use-case.spec.ts`. |
| Modificaciones del equipo | `@DanielHaro28` pidió coordinar con el PR abierto de `#119` (`PR #123`), revisó las pruebas escritas por la IA (D-59) e indicó 1 hora real (D-169). En revisión del PR `#126`, se endurecieron las reglas de presentación en `eslint.config.js` (rutas relativas a `domain/` manteniendo la excepción D-22 de `common/domain/domain-error.js`, puertos y tokens de repositorio), se desacopló `LevelsController` reexportando `LevelDocument` en `upsert-level.use-case.ts`, se añadieron 3 pruebas negativas en `eslint-boundaries.spec.ts`, se corrigió la flecha `ADP --> DB` en `docs/diagrams/capas.mmd` y se regeneró `docs/diagrams/capas.png`. |
| Lecciones | En `eslint.config.js`, incluir `'domain'` desde `builtinModules` de Node bloqueaba por coincidencia de patrón todas las rutas `**/domain/**`; se listaron los built-ins sin `'domain'` más `'node:*'`. Además, `ESLint.lintText` con `projectService` requiere rutas de archivos existentes en `tsconfig.json` para ejecutar las reglas de imports/globals. |

### IA-332 · Panel web de solo lectura para logs y datos del juego (#125) — compartido

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium), con subagentes de pruebas, revisión de arquitectura y revisión de seguridad |
| Prompt | «Implementar story #125, como el skill, los sub agentes de seguridad y arquitectura de modelo hydrogen medium, tambien el de las pruebas hydrogen, me asignas el issue. recuerda DRY, SOLID.» y «A,A,A, Ok» |
| Resultado | Issue `hexablock-api#125` asignado, rama `feat/125-admin-panel`. En `docs/contracts/openapi.yaml`: 7 endpoints de solo lectura bajo `/v1/admin/*` y sus esquemas. En `src/common/`: `InMemoryLogBuffer` (`ILogBufferWriter` / `ILogBufferReader`) conectado a `NestLogger`, `accessLogMiddleware` y `GlobalExceptionFilter`, más CSP estricta (`adminHelmet`, sin `'unsafe-inline'`) para `/admin` en `src/app.setup.ts`. En `src/modules/admin/`: arquitectura de 4 capas (`admin-policies.ts`, 7 casos de uso de solo lectura con puertos segregados, `PrismaAdminReader` con `select` explícito sin `passwordHash`, `AdminController` con `@Roles('ADMIN')`, `AdminPanelController` sirviendo la SPA en HTML/CSS/JS vanilla usando `sessionStorage` y `textContent`), registrado en `eslint.config.js` y `AppModule`. Pruebas TDD: `in-memory-log-buffer.spec.ts`, `admin-policies.spec.ts`, `admin-use-cases.spec.ts` (vía `AdminTestApi`) y `test/e2e/admin.spec.ts` (vía `AdminHttpTestApi`). |
| Modificaciones del equipo | @DanielHaro28 eligió las opciones A, A, A (documentar `/v1/admin/*` en `openapi.yaml`, enmascarar correos en búsquedas y servir SPA vanilla + buffer en memoria), aprobó el plan y revisó las pruebas escritas por la IA (D-59). En revisión del PR `#127`, se corrigieron el auxiliar E2E (`admin-http.test-api.ts`), el aislamiento de sesión en `admin-panel.js.ts` (con prueba en `admin-panel-js.spec.ts`), el conteo de jugadores (`role: 'USER'`), el ordenamiento y agregación global del leaderboard en `PrismaAdminReader`, el filtro `kind` (`purchase`/`power`) y los mínimos de `jars`/`units` en `openapi.yaml`. Queda sincronizar el contrato en `hexablock-app#423`, correr E2E con PostgreSQL en CI y verificar tras el despliegue en EC2. |
| Lecciones | El subagente de arquitectura detectó que `admin-query.dto.ts` y `admin-panel.html.ts` usaban `hexa-match` y `triangle` en lugar de `hexa-merge`, `tri`, `cube` y `any` del contrato; se alinearon contra `common.schema.json`. El subagente de pruebas detectó nombres sin `_when_` y acceso directo al doble `logBuffer` desde la prueba, corregido con `givenLogs(...)` en `AdminTestApi`. |

### IA-333 · Dependencias del diagrama de arquitectura y ampliación de los SVG — solo API

| Campo | Contenido |
|---|---|
| Fecha | 13-12-2026 |
| Herramienta | Codex (GPT-6) |
| Prompt | Mostrar las conexiones reales de infraestructura a adaptadores, casos de uso, puertos y dominio. Ampliar los diagramas al hacer clic desde GitHub. Mostrar todas las relaciones de clase, usar referencias grises entre bloques y solo flechas continuas de uso en arquitectura. Aplicar notación UML para asociación, agregación, composición y herencia en clases. Revisar los recuadros sin relaciones en ambos diagramas. |
| Resultado | Extracción de referencias de TypeScript y enlaces de inyección de NestJS, puertos diferenciados, visor con navegación entre dependencias y enlaces a los SVG a tamaño completo. |
| Modificaciones del equipo | @DanielHaro28 revisó las flechas de dependencias, el visor comprimido y los enlaces en el README antes de fusionar el PR #133 |
| Lecciones | Las firmas genéricas de los controladores requieren resolver los tokens de las fábricas. Las referencias grises permiten saltar entre bloques. Se revisan también los consumidores a través de funciones y constantes. El generador detecta recuadros sin conexión visible en las dos vistas. Se incorporó el módulo admin, se comprimieron los SVG del visor y se actualizó el README con la navegación y el enlace a la guía para APP. |

### IA-334 · Límites de Adaptadores a Dominio — solo API

| Campo | Contenido |
|---|---|
| Fecha | 14-12-2026 |
| Herramienta | Codex (GPT-6) |
| Prompt | Permitir dependencias 3 → 1 solo para mappers y repositorios. Corregir el código, ESLint y los diagramas. |
| Resultado | Política de acceso en Aplicación, contratos de errores, operaciones transaccionales en repositorios y validación común en ESLint y D2. |
| Modificaciones del equipo | @DanielHaro28 revisó el código, la lista de excepciones y las pruebas escritas por la IA (D-59), e indicó 1 hora real (D-169). Se actualizó la rama con main (#131 y #132) y se verificó el CI completo en verde antes de fusionar el PR #130. |
| Lecciones | Modelar los mappers y los tipos de salida permite distinguir dependencias directas de transitivas. |

### IA-335 · Cierre de AI_USAGE.md (cuadro de asistencia, herramientas y reflexión) y actualización del README — solo API

| Campo | Contenido |
|---|---|
| Fecha | 14-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium) |
| Prompt | Literal: «hay que hacer algo mas con ai usage resumen cuadro algo?» (con el enunciado adjunto) y «haz todo eso en un nuevo PR» |
| Resultado | Sin Issue propio: cierre documental para la entrega final (§7.2 y §8). En `AI_USAGE.md`: tabla §1 actualizada con OpenAI Codex (GPT-6) y los modelos usados en Antigravity; cierre de los campos pendientes en §3; cuadro resumen final de asistencia por área en §4.1; redacción de la reflexión del equipo en §4.3; y esta entrada (`IA-335`). En `README.md`: sección *AI usage documentation* alineada con las herramientas y el porcentaje estimado |
| Modificaciones del equipo | @DanielHaro28 solicitó la auditoría contra el enunciado §7.2 y revisa los porcentajes estimados y la reflexión en el PR antes de fusionarlo |
| Lecciones | Auditar `AI_USAGE.md` contra el enunciado al cierre detectó campos `⚠️` que habían quedado de borradores iniciales (§4.1 congelado en IA-85 y §4.3 vacío) y herramientas incorporadas al final (Codex y modelos de Antigravity) que faltaban en §1 y en el README |

### IA-338 · Actualizar `RN-TND-21` (`D-273`, `D-296`) en `02-RN-TIENDA.md` — compartido

| Campo | Contenido |
|---|---|
| Fecha | 14-12-2026 |
| Herramienta | Antigravity (Gemini 4 Neon Medium) |
| Prompt | «abrelos en API tambien y los mergeas los 2» |
| Resultado | Rama pareada `docs/sync-delivery-docs` en `hexablock-app` y `hexablock-api`: actualización idéntica de `docs/requirements/02-RN-TIENDA.md` (`RN-TND-21`) para reflejar el cierre de `D-273` (12-12, avatar local en Ajustes › Cuenta sin cambios al contrato) y `D-296` (13-12, visible en la cabecera de Inicio) |
| Modificaciones del equipo | Solicitado y aprobado por @DanielHaro28 |
| Lecciones | Mantener el mismo nombre de rama en ambos repos permite que `docs-check.yml` valide `check_shared.py` contra la rama pareada antes de integrar |
## 4. Evaluación crítica

### 4.1 Porcentaje aproximado de asistencia

Entre el 11-11-2026 y el 14-12-2026 se registraron **100 entradas** en este repositorio (`IA-01` a `IA-335`, compartiendo numeración con `hexablock-app`). El porcentaje estimado refleja el código y la documentación que contaron con generación o asistencia de IA; todas las decisiones de arquitectura (`D-*`), las reglas de negocio, la revisión por PR y la aprobación final fueron responsabilidad del equipo.

| Área del repositorio | Asistencia estimada de IA | Rol del equipo y verificación |
|---|---|---|
| Código de producción (`src/`) | ~80–85 % | El equipo definió la Clean Architecture, los puertos, el contrato OpenAPI y las decisiones (`D-*`); cada módulo pasó por ESLint de capas, revisiones de arquitectura y seguridad y PR revisados |
| Pruebas automatizadas (`test/` — unitarias, integración, E2E y Testing APIs) | ~80–85 % | Seguidas con TDD, AAA y Testing APIs (D-231); revisadas y ajustadas por el equipo (D-59) y verificadas con pruebas de mutación y umbrales de cobertura en CI |
| Documentación, contratos y diagramas (`docs/`, `README.md`, `AI_USAGE.md`) | ~85–90 % | Redactada con asistencia de Claude, Claude Code, Antigravity y Codex a partir de decisiones del equipo; verificada por CI (`docs-check`, `check_contracts.py` y `check_tables.py`) |
| Infraestructura, CI/CD y despliegue (`.github/workflows/`, `Dockerfile`, `ops/`) | ~75–80 % | Workflows, Docker y guías asistidos por IA; la provisión real de EC2, credenciales, llaves SSH, secretos de GitHub y validación en producción fueron ejecutados por el equipo sin exponer secretos a la IA |
| **Total aproximado del repositorio** | **~80–85 %** | **100 % revisado, integrado por PR con CI en verde y bajo responsabilidad técnica del equipo** |

### 4.2 Resultados incorrectos o mejorables y cómo se detectaron

| Problema | Cómo se detectó | Corrección |
|---|---|---|
| Mermaid para todos los diagramas, aunque no dibuja la notación de plantilla de §4.1 | Contraste con el enunciado | Diagrama de clases en PlantUML (ADR rev. 1.4) |
| Estrellas válidas "0–3" en SEC-API-06, mientras RN-COM-108 decía 1–3 | Revisión cruzada (IA-07) | 1–3 (D-10: completar da al menos 1★) |
| E-COM-3 con un puntaje de Hexa Sort imposible (100; el mínimo es 101) | Revisión cruzada contra RN-HS-60 (IA-07) | 112 |
| ADR admitía "argon2 (o bcrypt)"; SECURITY exige argon2id | Revisión cruzada (IA-07) | ADR rev. 1.7 |
| Tablas de Markdown rotas (SEC-AGT-05 y 07; barras `\|q\|` en RN-HEX-05 y 07) | Script que cuenta columnas (IA-07) | Separadores agregados y barras escapadas |
| La propuesta D-27 (figura en la clave del progreso) se apartaba del enunciado §5.2 | Lectura completa del enunciado (IA-07) | Dos opciones registradas en D-27 para que decida el equipo |
| G-09 figuraba como hecha, pero la plantilla de PR no estaba en los repos | Al clonar los repos (IA-08) | Se agrega con el PR #1 |
| PR sin la plantilla del repo y título sin ámbito | Pregunta del usuario (IA-08) | Título `docs(planning): …` y descripción con la plantilla |
| El plan del setup de AWS suponía la consola clásica (elegir `us-east-1`, usuario root e IAM), pero la cuenta usa la experiencia nueva, que asigna la región | Captura de la consola enviada por el usuario y documentación de AWS (IA-49) | D-108: región `us-east-2`; plan ajustado a AWS Builder ID y MFA en AWS Settings |
| Claude anticipó que `sshd -T` mostraría el `AuthorizedKeysCommand` de EC2 Instance Connect, pero mostró `none` | Salida que envió el usuario, y una segunda sesión de Instance Connect abierta antes de cerrar la primera (IA-52) | Se explicó que Instance Connect pasa la opción al arrancar el servicio; el acceso se comprobó con la segunda sesión |
| Llamó `P-xx` a una decisión nueva (D-126); en el proyecto `P-*` son las preguntas al profesor, y además la dejó abierta en `PENDIENTES.md` aunque el usuario ya la había decidido | El usuario (IA-56) | Se registró como D-126 y se cerró en `DECISIONES.md` |
| `/ai-usage` nueva editó `shuffle.dart` y dejó pendiente el número de PR | Evaluación con `skill-creator`, primera iteración (IA-57) | Solo cambia `AI_USAGE.md` y usa el Issue; la segunda iteración lo confirmó |
| `next_id.py` contaba como usados los IDs de ejemplo de su comentario y de una skill | Corriendo el script sobre los repos reales (IA-57) | Solo cuenta Markdown fuera de `.claude/`, con una prueba por caso |
| Al editar en lote los cuerpos de 26 Issues, un corte de conexión dejó vacío el de #52 (HM-04): el script escribía aunque la lectura hubiera fallado (IA-65) | Verificación posterior del largo y del responsable de cada Issue | Texto restaurado desde el historial de ediciones de GitHub (GraphQL `userContentEdits`); los reintentos se negaban a escribir un cuerpo sin la forma esperada |
| D-137 pedía rebasar la rama del siguiente PR apilado, lo que exige un *force push* que SEC-AGT-02 prohíbe (IA-63, IA-68) | El *hook* de git bloqueó el *force push* al integrar la primera parte de HL-02 | Precisión de D-137 en los dos repos: merge de `main` en vez de rebase |
| El esquema Prisma de ARQ-04-API (`url = env(...)` en el `datasource`) no es válido en Prisma ORM 7, la versión elegida en D-89 | `prisma validate` al crear el esquema (IA-75) | La URL pasa a `prisma.config.ts`; el esquema y la nota de ARQ-04-API §2 quedan alineados con Prisma 7 |
| Regla de ESLint "un módulo no importa la infraestructura de otro" con un patrón que nunca coincidía (los imports relativos no llevan `modules/`) | Archivos de muestra que debían fallar y no fallaban (IA-75) | Patrón `**/<módulo>/infrastructure/**`, comprobado con un import cruzado y con uno del propio módulo |
| Código `malformed-json` para el JSON mal formado, basado en un dato de `body-parser` que Nest descarta al convertir el error | Prueba e2e con un cuerpo roto (IA-76) | Se eliminó la rama; el error usa `invalid-request` con puntero vacío |
| Rutas de prueba POST sin `@HttpCode(200)`, aunque el contrato del login dice 200 | Prueba e2e que esperaba 200 (IA-76) | `@HttpCode(200)` en las rutas de prueba |
| El límite estricto de `/v1/auth/*` se saltaba con `POST /V1/AUTH/login`, porque la ruta se comparaba con mayúsculas y minúsculas y Express no distingue | Revisión de otro integrante del PR (IA-76) | Comparación en minúsculas y prueba e2e con la ruta en mayúsculas. El primer intento, `case sensitive routing`, no tenía efecto y se descartó al ver que la prueba daba 429 en vez de 404 |
| Una prueba que debía comprobar que `too-short` va antes que `too-common` usaba una contraseña que no estaba en la lista, así que pasaba aunque el orden fuera otro | Al revisar qué contraseña usaba (IA-77) | Se quitó: la lista solo tiene entradas de 15 o más caracteres y el orden no se puede probar con ella |
| La lista de la NCSC incluye volcados hexadecimales de otro texto (`$HEX[...]`) como si fueran contraseñas | Al leer las entradas de 15 o más caracteres (IA-77) | Se filtraron al generar `common-passwords.ts` |
| El cursor de niveles aceptaba otras escrituras base64url de los mismos bytes (`MTJ` valía igual que `MTI`) | Prueba con ese alias (IA-79) | `decode` compara con la forma exacta que escribe `encode` |
| La prueba de "la versión debe subir" no probaba la regla del caso de uso: el *fake* del repositorio también la aplicaba y quitarla no hacía fallar nada | Comprobación de mutación sobre el caso de uso (IA-82) | El *fake* no aplica la regla; el adaptador la prueba con PostgreSQL, también con dos peticiones a la vez |
| `check-traceability.js` buscaba `describe(` en todo el texto de los `.spec.ts` y los *fixtures* de su propia prueba usaban IDs reales (`E-COM-2`, `SEC-API-01`, etc.), creando un falso positivo permanente (IA-157) | Revisión de arquitectura y seguridad antes del PR | Se ancló `DESCRIBE_CALL_RE` al inicio de línea, se cambiaron los *fixtures* a IDs sintéticos (`E-TST-*`, `SEC-*-9*`) y se añadió prueba contra falsos positivos en comentarios y cadenas |
| La IA escribió el código de ECO-01 antes que sus pruebas, al revés de `/implement-story` §3 | La IA lo advirtió al correr las pruebas (IA-260) | Tres mutaciones del código para confirmar que las pruebas fallan por la razón esperada; las siguientes historias empiezan por las pruebas |
| E-ECO-2 usaba, con el perfil de E-ECO-1, una Bomba pagando su precio, aunque ese perfil tiene la Bomba del logro de Lines y RN-POD-11 gasta primero el inventario | La prueba de E-ECO-1 con el `economy.json` real (IA-262) | E-ECO-2 usa dos Bombas, la del regalo y una pagada: los números no cambian |
| `SeedConsoleAdapter` usó `ILogger.log`/`error` (que solo existen en `Logger` de NestJS) y `seed-console.adapter.spec.ts` instanció el adaptador directo incumpliendo D-231 | `npm run build` y el subagente revisor de pruebas (IA-331) | Se introdujo `SeedConsoleOutput` con `new Logger('Seed')` por defecto en `SeedConsoleAdapter` y se extrajo `SeedConsoleTestApi` en `test/support/api/` |
| `admin-query.dto.ts` y `admin-panel.html.ts` listaban `hexa-match` y `triangle` en lugar de `hexa-merge`, `tri`, `cube` y `any` del contrato (IA-332) | Revisión de arquitectura contra `docs/contracts/schemas/common.schema.json` | Se alinearon `GAME_IDS`, `TOPOLOGIES`, `LEVEL_TOPOLOGIES` y los `<select>` del panel con el contrato |

### 4.3 Reflexión del equipo

- **Impacto en la productividad:** La IA redujo de forma significativa el tiempo invertido en código repetitivo de NestJS/Prisma, en el port de reglas compartidas desde Dart a TypeScript, en la redacción de contratos OpenAPI/JSON Schema y en la generación de diagramas D2 y pruebas automatizadas. Esto permitió completar las cuatro variantes, sincronización incremental, cartera idempotente, panel de administración de solo lectura y despliegue continuo en AWS EC2 dentro del plazo del semestre.
- **Impacto en la calidad del código:** La calidad solo se mantuvo alta cuando la IA trabajó dentro de **barreras verificables y automáticas**: reglas de ESLint para Clean Architecture, verificación del contrato OpenAPI y de trazabilidad en CI, flujo TDD con comprobación de mutaciones y revisiones sistemáticas con subagentes de arquitectura y seguridad antes de cada PR. Sin esos controles, la IA tendía a introducir atajos (filtraciones entre capas, nombres fuera del contrato o pruebas frágiles que pasaban sin validar la regla real).
- **Qué funcionó mejor:** Convertir cada ambigüedad del enunciado en una decisión explícita (`D-*`), mantener instrucciones versionadas en el repositorio (`CLAUDE.md`, `.claude/rules/`), trabajar en PR pequeños y registrar los errores detectados en §4.2 para evitar repetirlos.
- **Limitaciones y lecciones aprendidas:** Las herramientas de IA cometieron errores en detalles de versiones recientes (Prisma ORM 7, experiencia nueva de AWS, límites sin signo de `xid8`), en concurrencia sutil de PostgreSQL (`FOR SHARE`, `REPEATABLE READ`) y en la coordinación de IDs entre ramas paralelas. La experiencia confirma que la IA funciona bien como acelerador de implementación y revisión, pero las decisiones de arquitectura, seguridad y calidad deben permanecer bajo control directo del equipo.

## 5. Fuentes de algoritmos y referencias sugeridos por la IA

| Tema | Fuente | Dónde se usa |
|---|---|---|
| Generador xorshift32 | G. Marsaglia, "Xorshift RNGs", *Journal of Statistical Software* 8(14), 2003 | `hexablock-app`: RN-COM-43, E-COM-1 (D-14) |
| Coordenadas axiales y cúbicas de hexágonos, vecindad, rotación y distancia | A. Patel, "Hexagonal Grids", Red Blob Games | `hexablock-app/docs/requirements/02-RN-TOPOLOGIAS.md` (RN-HEX-*) |
| Riesgos de seguridad | OWASP API Security Top 10 (2023), OWASP Top 10:2025, OWASP MASVS, OWASP Top 10 for Agentic Applications (2026) | `docs/security/SECURITY-BASELINE.md` |
| Formato de commits | Conventional Commits 1.0.0 | Enunciado §6.2, ADR-001 §2.4 |
| Parámetros de argon2id (19 MiB, 2 pasadas, 1 hilo) | OWASP, *Password Storage Cheat Sheet*, 2026 | `Argon2PasswordHasher` |
| Reglas de contraseñas (longitud 15 a 128, sin reglas de composición, lista de comunes) | NIST SP 800-63B rev. 4, *Digital Identity Guidelines: Authentication*, 2025 | `PasswordPolicy`, D-52 |
| Lista de contraseñas comunes | UK National Cyber Security Centre, *100k most used passwords*, publicada en SecLists (D. Miessler, licencia MIT) | `common-passwords.ts` |

Cuando el código implemente uno de estos algoritmos, el comentario de la clase cita la fuente (§7.3).

## 6. Plantilla para nuevas entradas

Copiar al final de la sección 3, con el siguiente ID libre (los IDs no se reutilizan):

```markdown
### IA-NN · <tarea> — <solo api | compartido>

| Campo | Contenido |
|---|---|
| Fecha | DD-MM-AAAA |
| Herramienta | <herramienta y modelo exacto> |
| Prompt | Literal o paráfrasis fiel |
| Resultado | Qué produjo (archivos, PR) |
| Modificaciones del equipo | Qué se cambió del resultado y por qué |
| Lecciones | Limitaciones o aprendizajes |
```
