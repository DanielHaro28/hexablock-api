# 02 — Reglas de negocio: economía (miel)

| Campo | Valor |
|---|---|
| Estado | Aprobado por el equipo (10-12-2026, D-262 a D-265) |
| Fecha | 2026-12-10 |
| Repositorio | **Compartido:** `hexablock-app` y `hexablock-api`, en `docs/requirements/`. Las dos copias deben ser **idénticas**: se modifica en un PR de cada repo, con el mismo cambio (`/paired-change`) |
| Relacionados | `02-RN-TIENDA.md` (compartido), `02-RN-CUENTA-PROGRESO-RANKING.md` (compartido); en la app, `02-RN-PODERES.md` |

**Por qué es un documento compartido:** la **app** calcula y muestra el saldo sin conexión, y guarda los gastos en su cola. El **servidor** es la fuente de verdad del saldo y del inventario de una cuenta (D-263): calcula la miel ganada con el progreso que ya recibe y guarda los gastos. Las dos partes deben aplicar **exactamente** la misma tabla y las mismas cuentas.

Formato de las reglas y estados (✅ acordada / 🟡 propuesta / ⚠️ decidir): ver `02-RN-COMUNES.md` §0 en el repo de la app. Términos: `01-GLOSARIO.md`.

| Parte | Responsable |
|---|---|
| Tabla de recompensas y logros (RN-ECO-10 a 14) | **Ambos**, con la misma configuración y los mismos ejemplos de prueba |
| Historial de gastos, saldo local y cola (RN-ECO-20 a 23, 30) | App |
| Saldo e inventario de la cuenta, validación de gastos (RN-ECO-31 a 34) | Backend (cálculo y endpoint) + app (cliente) |
| Invitado y perfiles (RN-ECO-35 a 37) | App |
| Pantalla (RN-ECO-40, 41) | App |

---

## 1. La miel

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-ECO-01 | La suite tiene **una sola moneda**, la **miel**, que se cuenta en **tarros** (enteros). Se gana jugando y se gasta en poderes (`02-RN-PODERES.md`) y en la tienda (`02-RN-TIENDA.md`). **Nunca se compra con dinero real** | Equipo | ✅ D-262 (10-12) |
| RN-ECO-02 | La miel y el inventario pertenecen al **perfil**: a la cuenta, o al perfil invitado del dispositivo (RN-COM-81). Con cuenta, el **servidor es la fuente de verdad**: al iniciar sesión en otro teléfono se recuperan el saldo y el inventario. El teléfono guarda una copia y funciona igual sin conexión (RN-COM-82) | Equipo | ✅ D-263 (10-12) |

## 2. Cómo se gana: una función del progreso

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-ECO-10 | La **miel ganada** es una **función del progreso consolidado** (RN-COM-80, 83): se calcula sumando la tabla de RN-ECO-11 sobre todas las variantes y todas las figuras del perfil. **No hay miel por eventos dentro de una partida**: los modificadores que premian un movimiento dan puntos, no miel | Equipo | ✅ D-262 (10-12) |
| RN-ECO-11 | **Tabla de recompensas.** Regalo inicial: **50**. Hexa Sort: por cada nivel completado, **10 + metas del nivel**. Hexa Fit: por cada nivel completado, **10 + 5 × estrellas** de su mejor intento. Hexa Lines y Hexa Merge: por cada figura con récord, **⌊ récord / 1000 ⌋**, con un máximo de **25** por figura. Los valores se leen de la configuración de economía, idéntica en la app y en el servidor (RN-COM-04) | Equipo | ✅ D-262 (10-12) |
| RN-ECO-12 | Como el progreso **solo mejora** (RN-COM-83), la miel ganada **solo sube**. Repetir un nivel igual no da miel; mejorarlo sí (una estrella más, un récord más alto) | Consecuencia de RN-ECO-10 | ✅ |
| RN-ECO-13 | La tabla usa el **progreso del jugador**, con o sin poderes (el mejor intento y el récord de RN-COM-80), no el resultado sin poderes que usa el ranking (RN-COM-116). Comprar un poder para ganar una estrella cuesta más miel de la que da, así que no hay ganancia infinita | Equipo | ✅ D-265 (10-12) |
| RN-ECO-14 | **Usos gratis por logros**, también función del progreso. Completar el nivel 5 de Hexa Sort regala **1 Martillo de Sort**; el nivel 5 de Hexa Fit, **1 Ojo de abeja**; un récord de **5 000** en Hexa Lines, **1 Bomba**; un récord de **5 000** en Hexa Merge, **1 Escoba**. Cada logro se regala una sola vez por perfil, en cualquier figura. Los logros se leen de la configuración de economía | Equipo | ✅ D-262 (10-12) |

## 3. Cómo se gasta: el historial de gastos

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-ECO-20 | Cada gasto es una **entrada del historial de gastos** con: **id único** (UUID generado en el teléfono), perfil, tipo (**compra** o **poder**), el artículo o el poder, los **tarros** pagados (0 si se usó el inventario), las **unidades** de inventario que suma o resta y la fecha. Las entradas **solo se agregan**: nunca se modifican ni se borran | Equipo | ✅ D-263 (10-12) |
| RN-ECO-21 | **Saldo** = miel ganada (RN-ECO-10) − Σ tarros de los gastos. **Inventario** de un artículo = regalados por logros (RN-ECO-14) + comprados − usados | Equipo | ✅ D-263 (10-12) |
| RN-ECO-22 | Un gasto en miel solo se acepta si **saldo − precio ≥ 0**. Si no alcanza, la compra o el poder se rechaza y nada cambia (RN-COM-21) | Equipo | ✅ D-264 (10-12) |
| RN-ECO-23 | **Deshacer no devuelve** miel ni unidades: revierte el tablero, no el gasto (RN-POD-12) | Equipo | ✅ D-266 (10-12) |

## 4. Sincronización

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-ECO-30 | Los gastos se guardan **primero en el teléfono** y, con sesión válida, se envían al servidor por la **cola de sincronización**, igual que el progreso (RN-COM-85, 86). El servidor los guarda **por id**: recibir dos veces la misma entrada no la duplica | Equipo | ✅ D-263 (10-12) |
| RN-ECO-31 | **El teléfono nunca envía miel ganada.** El servidor la calcula con el progreso que tiene de esa cuenta (RN-ECO-10) y responde con el saldo, la miel ganada, la gastada y el inventario; la app los guarda como los valores de la cuenta | Equipo | ✅ D-263 (10-12) |
| RN-ECO-32 | **Dos teléfonos sin conexión.** Los historiales se juntan **por id** (unión), así que el resultado no depende del orden ni de las repeticiones, como RN-COM-84. Si después de juntarlos el saldo queda **negativo**, no se puede gastar miel hasta que vuelva a ser ≥ 0; lo comprado se conserva. Si el inventario de un artículo queda negativo, ese artículo no se puede usar hasta que vuelva a ser ≥ 1 | Equipo | ✅ D-264 (10-12) |
| RN-ECO-33 | **Validación del servidor**, entrada por entrada: rechaza la que nombra un artículo o un poder **desconocido**, la que paga **otros tarros** que su precio del catálogo (RN-TND-03), la que tiene tarros o unidades **negativos** donde no corresponde y la de un **cosmético ya comprado** (RN-TND-12). Una rechazada no invalida las demás: vuelve con su motivo y la app la quita de su historial (la compra se deshace; un poder ya usado no se revierte en el tablero, solo deja de cobrarse) | Equipo, SEC-API-06 | ✅ D-263 (10-12) |
| RN-ECO-34 | Al **iniciar sesión** en un dispositivo, se descargan el saldo, el inventario y el historial de gastos de la cuenta, junto con el progreso (RN-COM-90) | Equipo | ✅ D-263 (10-12) |
| RN-ECO-35 | **Invitado.** El perfil invitado tiene su propio historial de gastos; su miel ganada se calcula en el teléfono con la misma tabla. Al **importar** el progreso de invitado a la cuenta (RN-COM-88), también se importan sus gastos: la cuenta recibe la miel de ese progreso (porque el servidor la calcula con el progreso consolidado) y los gastos que la pagaron. Si el jugador no importa, el historial queda en el perfil invitado | Equipo | ✅ D-263 (10-12) |
| RN-ECO-36 | Al **cerrar sesión**, el teléfono vuelve al saldo del perfil invitado. El de la cuenta queda guardado localmente para cuando vuelva (como RN-COM-89) | Equipo | ✅ D-263 (10-12) |
| RN-ECO-37 | En **jugar sin guardar** (RN-COM-114) no se puede gastar ni comprar: la barra de poderes y la tienda quedan deshabilitadas, porque no se puede escribir el gasto | Consecuencia de RN-COM-114 | ✅ |

## 5. Pantalla

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-ECO-40 | El **contador de tarros** se ve en Inicio, en la tienda y en cada partida con barra de poderes. Sin conexión muestra el saldo local; al sincronizar, el servidor puede corregirlo | Equipo | ✅ D-262 (10-12) |
| RN-ECO-41 | Si el saldo es **negativo** (RN-ECO-32), el contador lo muestra y explica que no se puede gastar miel hasta que vuelva a ser ≥ 0 | Equipo | ✅ D-264 (10-12) |

## 6. Casos borde

| Caso | Resultado |
|---|---|
| El servidor actualiza la tabla de recompensas | La miel ganada de todas las cuentas se recalcula sola, porque es una función del progreso. La app usa la tabla de su versión hasta sincronizar; el valor del servidor manda |
| Un nivel se actualiza (sube su `version`) | El progreso del nivel se guarda por `id` (RN-COM-74): la miel de ese nivel no cambia salvo que cambien sus metas (Sort), en cuyo caso se usa la versión vigente en el servidor |
| Se gasta un poder del inventario sin conexión y el servidor rechaza la entrada | El tablero no se revierte (la partida pudo seguir); la entrada sale del historial y el inventario vuelve a contar esa unidad |
| La misma entrada llega desde dos teléfonos | Es la misma por id: cuenta una sola vez (RN-ECO-32) |

## 7. Ejemplos (se convierten en pruebas)

**E-ECO-1 — Miel ganada.** Un perfil con: dos niveles de Hexa Sort completados, S1 (2 metas) y S2 (3 metas); dos de Hexa Fit, F1 con 2★ y F2 con 3★; Hexa Lines con récord 12 850 en hexágonos y 2 400 en cuadrados; Hexa Merge sin partidas.

| Parte | Cuenta | Tarros |
|---|---|---|
| Regalo inicial | 50 | 50 |
| Hexa Sort | (10 + 2) + (10 + 3) | 25 |
| Hexa Fit | (10 + 5 × 2) + (10 + 5 × 3) | 45 |
| Hexa Lines | ⌊12 850 / 1000⌋ + ⌊2 400 / 1000⌋ = 12 + 2 | 14 |
| **Miel ganada** | | **134** |

Además, el récord de 12 850 en Hexa Lines cumple el logro de RN-ECO-14: el perfil recibe **1 Bomba** en el inventario (un regalo, no miel).

**E-ECO-2 — Saldo, inventario y rechazo.** Con la miel ganada de E-ECO-1 (134): comprar el paquete de 3 Martillos de Sort (75) y usar dos Bombas: la primera sale del regalo de E-ECO-1 (0 tarros, RN-POD-11) y la segunda se paga (35) → saldo = 134 − 110 = **24**; inventario de Martillo de Sort = **3** y de Bomba = **0**. Intentar comprar un tema de 120 → **rechazado**, nada cambia (24 − 120 < 0). Usar un Martillo de Sort del inventario → gasto de **0 tarros**, inventario **2**, saldo **24**.

**E-ECO-3 — Dos teléfonos sin conexión.** Saldo de la cuenta: 60. El teléfono A compra un avatar de 40 (entrada `a1`); el teléfono B usa una Bomba pagando 35 (entrada `b1`). Al sincronizar los dos: historial = {`a1`, `b1`} → saldo = 60 − 75 = **−15**. No se puede gastar miel hasta ganar al menos 15; el avatar sigue comprado. Si A vuelve a enviar `a1`, el saldo no cambia.

**E-ECO-4 — Repetir no paga, mejorar sí.** Con el perfil de E-ECO-1: completar otra vez S1 con menos movimientos cambia su mejor intento, pero la tabla de Sort solo cuenta niveles completados → la miel ganada sigue en **134**. Subir F1 de 2★ a 3★ → **139** (+5).

**E-ECO-5 — Logro.** Completar el nivel 5 de Hexa Sort por primera vez → inventario de Martillo de Sort +1, sin entrada en el historial de gastos (es parte de la miel y los regalos calculados del progreso). Completarlo otra vez no regala otro.
