# 02 — Reglas de negocio: tienda

| Campo | Valor |
|---|---|
| Estado | Aprobado por el equipo (10-12-2026, D-269) |
| Fecha | 2026-12-10 |
| Repositorio | **Compartido:** `hexablock-app` y `hexablock-api`, en `docs/requirements/`. Las dos copias deben ser **idénticas** (`/paired-change`) |
| Relacionados | `02-RN-ECONOMIA.md` (compartido); en la app, `02-RN-PODERES.md` |

**Por qué es un documento compartido:** la **app** muestra el catálogo y compra sin conexión; el **servidor** valida cada compra contra el mismo catálogo (RN-ECO-33). Los dos leen el **mismo archivo de catálogo**.

Formato de las reglas y estados: ver `02-RN-COMUNES.md` §0 en el repo de la app. Términos: `01-GLOSARIO.md`.

---

## 1. Qué se vende

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-TND-01 | La tienda vende con **miel** (RN-ECO-01), nunca con dinero real. Hay cuatro tipos de artículo: **poder suelto** (1 uso, es el precio que se paga al usar un poder sin inventario, RN-POD-11), **paquete de poderes** (varios usos de un poder, más baratos que sueltos), **tema** (otro juego de colores de la app) y **avatar** (un ícono del perfil) | Equipo | ✅ D-269 (10-12) |
| RN-TND-02 | **Catálogo:** un archivo JSON incluido en la app (`app/assets/shop/catalog.json`) con una **copia idéntica** en la API, como los niveles incluidos (D-61, lo comprueba `check_shared.py`). Cambia con cada versión. Cada artículo tiene: `id`, `kind` (`power`, `pack`, `theme`, `avatar`), `price` en tarros, el contenido (poder y unidades, tema o avatar), el nombre en es y en, y `order` para mostrarlo | Equipo | ✅ D-269 (10-12) |
| RN-TND-03 | El `id` de un artículo es legible, se escribe a mano y **nunca cambia ni se reutiliza** (`pack-sort-hammer-3`, `theme-lavanda`, `avatar-abi-taza`). El **precio de un `id` nunca cambia**: para cambiarlo se crea otro `id` y el anterior se marca **retirado** (deja de mostrarse, pero lo comprado con él sigue valiendo) | Equipo | ✅ D-269 (10-12) |
| RN-TND-04 | Validaciones del catálogo (al empaquetar la app y al cargarlo en la API): ids únicos; precios enteros > 0; un paquete trae de 2 a 10 unidades de un poder existente; un tema nombra un juego de tokens que existe en la app; un avatar nombra un dibujo que existe en la app; nombres en es y en | Equipo, SEC-MOB-06 | ✅ D-269 (10-12) |

**Catálogo inicial** (los precios de los poderes sueltos son los de `02-RN-PODERES.md` §5):

| `id` | Tipo | Contenido | Precio |
|---|---|---|---|
| `pack-sort-hammer-3` | Paquete | 3 Martillos de Sort | 75 |
| `pack-lines-bomb-3` | Paquete | 3 Bombas | 90 |
| `pack-merge-broom-3` | Paquete | 3 Escobas | 75 |
| `pack-fit-eye-3` | Paquete | 3 Ojos de abeja | 40 |
| `theme-lavanda` | Tema | Fondo lavanda y fichas pastel frías | 120 |
| `theme-menta` | Tema | Fondo menta y fichas pastel cálidas | 120 |
| `theme-noche` | Tema | Modo oscuro con miel brillante | 150 |
| `avatar-abi-taza` | Avatar | Abi con su taza | 40 |
| `avatar-abi-celebrando` | Avatar | Abi celebrando | 40 |
| `avatar-avispa` | Avatar | La avispa de los modificadores | 60 |
| `avatar-flor` | Avatar | La flor | 40 |
| `avatar-tarro` | Avatar | El tarro de miel | 40 |
| `avatar-panal` | Avatar | El panal | 40 |
| `avatar-mariquita` | Avatar | La mariquita | 60 |
| `avatar-caracol` | Avatar | El caracol | 60 |
| `avatar-oruga` | Avatar | La oruga | 60 |
| `avatar-mariposa` | Avatar | La mariposa | 60 |

## 2. Comprar

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-TND-10 | Comprar: se comprueba el saldo (RN-ECO-22), se escribe la entrada de gasto (RN-ECO-20) y el artículo entra al **inventario** en la misma unidad de trabajo. Si algo falla, no queda ni el gasto ni el artículo | Equipo | ✅ D-269 (10-12) |
| RN-TND-11 | **Sin conexión** se compra con el saldo local; la entrada se envía al sincronizar (RN-ECO-30) | Equipo | ✅ D-269 (10-12) |
| RN-TND-12 | **Temas y avatares se compran una sola vez**: después la tienda muestra «Usar» o «En uso». Los paquetes se pueden comprar las veces que se quiera | Equipo | ✅ D-269 (10-12) |
| RN-TND-13 | **Lo comprado no se pierde:** los temas y avatares quedan en el perfil para siempre; los poderes, hasta usarlos | Equipo | ✅ D-269 (10-12) |

## 3. Usar lo comprado

| ID | Regla | Fuente | Estado |
|---|---|---|---|
| RN-TND-20 | **Tema:** se elige en Ajustes, solo entre los del inventario; el tema por defecto siempre está. Es otro juego de tokens de la `ThemeExtension` de la app (D-152). La elección se guarda en las preferencias del perfil | Equipo | ✅ D-269 (10-12) |
| RN-TND-21 | **Avatar:** se elige en el perfil (Ajustes › Cuenta), solo entre los del inventario, y se guarda en el perfil local del teléfono (no sale al ranking ni viaja por la API, D-273); también se muestra en la cabecera de Inicio (D-296) | Equipo | ✅ D-273 (12-12), D-296 (13-12) |
| RN-TND-22 | **Poderes del inventario:** se gastan en la partida antes que la miel (RN-POD-11) | Equipo | ✅ D-266 (10-12) |

## 4. Casos borde

| Caso | Resultado |
|---|---|
| La app tiene un catálogo más nuevo que el servidor | No pasa si el servidor se despliega primero (el CI despliega la API antes de publicar la app). Si pasa, el servidor rechaza la compra con `unknown-item` y la app la deshace, como cualquier rechazada (RN-ECO-33, D-277) |
| Un artículo se retira mientras el jugador lo tiene en el carrito de la pantalla | La compra con el `id` retirado se rechaza con «Este artículo ya no se vende» (`item-retired`); nada cambia. También se rechaza una compra hecha sin conexión antes del retiro que llega después: la app la deshace y los tarros vuelven al saldo (D-277) |
| Comprar dos veces el mismo tema desde dos teléfonos sin conexión | El servidor acepta la primera y rechaza la segunda (RN-ECO-33); la app quita la segunda y devuelve sus tarros |

## 5. Ejemplos (se convierten en pruebas)

**E-TND-1 — Cosmético una sola vez.** Saldo 300. Comprar `theme-lavanda` (120) → saldo **180**, tema en el inventario. Volver a comprarlo → **inválido**, la tienda muestra «Usar»; el saldo sigue en 180.

**E-TND-2 — Paquete repetible.** Saldo 180. Comprar dos veces `pack-fit-eye-3` (40) → saldo **100**, inventario de Ojo de abeja **6**.

**E-TND-3 — Precio que no coincide.** El servidor recibe una compra de `pack-sort-hammer-3` pagada con 60 tarros → **rechazada** («precio distinto al del catálogo»); el resto del lote se acepta.
