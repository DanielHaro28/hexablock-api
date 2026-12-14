# HexaBlock APP · Contexto para la siguiente conversación

## Solicitud para Codex

Trabaja en `hexablock-app` y actualiza los diagramas de arquitectura y clases de la aplicación Flutter. Toma como referencia visual y funcional el trabajo de API en el [PR #128](https://github.com/DanielHaro28/hexablock-api/pull/128). Comprueba si se fusionó y consulta la última versión de sus archivos en `docs/diagrams/d2/`. Los cambios solicitados para APP se describen abajo. Usa las dependencias reales de Dart y conserva el contenido útil que ya existe en APP.

## Punto de partida

- Trabaja en el repositorio [hexablock-app](https://github.com/DanielHaro28/hexablock-app). Consulta [hexablock-api](https://github.com/DanielHaro28/hexablock-api) como referencia. Comprueba el estado de Git y respeta los cambios locales.
- Revisa `README.md`, `docs/diagrams/d2/render.sh`, `boundaries.dart`, `architecture.py`, `dependencies.md`, los cuatro archivos D2 por capa y sus SVG. Conserva el diagrama de extensibilidad y las vistas por capa si siguen siendo útiles.
- El extractor de APP ya usa el analizador de Dart. Amplíalo para generar las relaciones y los miembros a partir de símbolos resueltos. Distingue tipos con el mismo nombre mediante la biblioteca y el paquete. Revisa también el registro de dependencias en la composición de la aplicación y las fábricas.

| Capa | Rutas iniciales según boundaries.dart |
|---|---|
| 1 · Dominio | `packages/hexa_engine/lib/`, `packages/hexa_topologies/lib/`, `packages/hexa_variants/lib/` |
| 2 · Aplicación | `packages/hexa_application/lib/` |
| 3 · Adaptadores | `app/lib/adapters/` |
| 4 · Infraestructura | `app/lib/config/`, `app/lib/frameworks/`, `app/lib/main.dart` |

Verifica las rutas en la versión actual. Separa código de producción, pruebas y archivos generados. Documenta el alcance.

## Arquitectura

Solo los mappers y repositorios pueden depender directamente de Dominio desde Adaptadores (3 → 1). Revisa ambos diagramas y el código. Si aparece otro salto, corrige la dependencia mediante Aplicación y añade una comprobación automática. No ocultes flechas reales.

1. Dibuja cuatro círculos concéntricos con Dominio en el centro e Infraestructura en el borde. Mantén los módulos alineados por sector cuando sea posible.
2. Usa un recuadro por clase o puerto, sin atributos ni métodos. Identifica los puertos visualmente. No agrupar varias clases en una caja.
3. Traza conexiones comprobadas entre recuadros concretos. Sigue el recorrido Infraestructura → Adaptador → Caso de uso o puerto → Dominio cuando exista. En arquitectura usa exclusivamente flechas continuas con el significado «usa». Esta regla también se aplica a las conexiones resueltas por inyección o implementación de puertos. Reserva la notación UML diferenciada para el diagrama de clases. No inventes relaciones para completar la cadena.
4. Coloca fuera de los círculos las integraciones que confirme el código. Revisar API por Dio, SQLite por Drift, almacenamiento seguro, preferencias, conectividad y audio. Conéctalas a sus consumidores reales.
5. Evita superposiciones y flechas que atraviesen clases o títulos. Si la vista general selecciona rutas para conservar legibilidad, permite explorar todas las referencias extraídas en el visor.

## Clases

- Ofrece una vista completa de las cuatro capas agrupada por módulo, además de los accesos por capa. Muestra atributos, constructores, métodos, tipos, parámetros, genéricos, visibilidad, getters y setters. Conserva los miembros privados.
- **Dentro de un bloque**, conecta directamente cada par de tipos relacionado. Refleja herencia, implementación, mixins, composición o asociación cuando se pueda demostrar, y dependencias de uso. No limites las salidas a una flecha por clase. Identifica las relaciones con una leyenda.
- **Notación UML solo en clases**. Asociación con línea continua y flecha abierta hacia el tipo conocido, o bidireccional cuando corresponda. Agregación con rombo hueco en el todo si las partes existen independientemente. Composición con rombo relleno en el propietario cuando controla la vida de las partes. Herencia con línea continua y triángulo hueco hacia la superclase. Implementación de interfaz con línea discontinua y triángulo hueco hacia la interfaz. Comprueba la propiedad en el código antes de asignar un rombo. La inyección de una dependencia por sí sola no demuestra composición.
- **Entre capas**, lleva la flecha desde la clase de origen hasta un recuadro gris en su bloque. Escribe el nombre exacto del destino, su capa y módulo. Por ejemplo, si un caso de uso utiliza una entidad de dominio, el recuadro gris lleva el nombre de la entidad. Mantén su definición completa en Dominio. Al pulsar la referencia debe abrirse la definición. Usa el mismo criterio para módulos separados cuando convenga evitar líneas largas.
- Evita duplicar las definiciones reales o contar referencias grises como clases. Conserva todas las conexiones aunque una clase tenga muchas. D2 con ELK y rutas ortogonales es el punto de partida.

## Revisión de recuadros aislados en ambas vistas

- Verifica por separado el grafo de dependencias y las líneas visibles de cada SVG. Un tipo que aparece en el panel lateral puede seguir sin flechas en la vista general.
- Cuenta las entradas y salidas de cada declaración completa. En clases, si una declaración solo tiene consumidores en otros bloques, muestra junto a ella una referencia gris al consumidor, con la flecha desde el consumidor hacia la declaración. Conserva el sentido de la relación y evita duplicar el recuento lógico.
- Comprueba los puntos de arranque, la configuración de inyección, los registros de estrategias, los alias de tipos y las constantes o funciones de biblioteca que intervienen en las referencias de Dart. Identifica los enlaces indirectos. Si un tipo carece realmente de referencias, documenta el caso sin inventar una flecha.
- Verifica que los extremos de las líneas toquen sus cajas, que las puntas tengan la orientación correcta y que el SVG abra por separado con el espacio de nombres `http://www.w3.org/2000/svg`. Incluye una comprobación reproducible contra futuras regresiones.

## Visor y README

- Genera fuentes D2, SVG vectoriales y un HTML autónomo con buscador, zoom al hacer clic, rueda, arrastre, ajuste a pantalla y navegación por conexiones entrantes y salientes. El visor debe funcionar sin servidor ni red. Actualiza la cámara mediante `viewBox` y `requestAnimationFrame`. Evita recalcular la disposición en cada evento o cargar todas las capas en el DOM si resulta lento. La API comprime los SVG dentro del HTML y los lee con DecompressionStream. Comprueba los límites de tamaño de APP al elegir la estrategia.
- Define `width`, `height` y `viewBox` en la raíz SVG. GitHub mostraba una miniatura de 150 px al omitir las dimensiones. En el README en inglés, enlaza las imágenes a su versión original con `?raw=true` y el visor HTML como descarga. Ejemplo de enlace de imagen para una ruta existente en APP:

```md
[![Domain classes](docs/diagrams/d2/01-domain.svg)](docs/diagrams/d2/01-domain.svg?raw=true)
```

- GitHub no ejecuta JavaScript en el README. Explica brevemente cómo abrir el HTML en el navegador. Conserva instrucciones reproducibles para regenerar y verificar los diagramas.

## Verificación y entrega

- Contrasta las declaraciones y los miembros con el código. Compara las relaciones extraídas con las representadas y comprueba que todas las referencias grises tengan un destino único.
- Prueba en navegador la búsqueda, la ampliación desde la vista completa, una clase con firmas largas, un salto entre capas y el regreso. Revisa cruces, líneas superpuestas, recortes y tiempos de respuesta. Comprueba que los enlaces de GitHub abran SVG grandes.
- Revisa las normas de documentación de APP y actualiza `AI_USAGE.md` cuando corresponda. Mantén el cambio en APP. Entrega un PR de documentación separado y comparte el enlace, las pruebas ejecutadas y las limitaciones pendientes. Deja la fusión para el equipo.
