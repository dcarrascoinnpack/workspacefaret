# Workspace Faret — auditoría, seguridad del Dashboard y propuestas visuales (2026-12-03)

Estado: **entregable inicial (etapas 1 a 4). Nada implementado en el portal, nada publicado, sin push.**
Solo se agregaron archivos en `docs/rediseno-workspace/`. La base de usuarios local de desarrollo tiene 4 usuarios de prueba (ids 9001–9004) para reproducir el problema; producción no se tocó.

- Comparación visual: abrir `docs/rediseno-workspace/comparar.html` (botón para cambiar entre tema claro y oscuro).
- Prototipos navegables: `prototipos/index.html?p=A|B|C&tema=claro|oscuro&vista=inicio|inicio2|inicio0|tabla|form|login` (`&nov=1` abre el aviso de novedades, `&tour=1` el recorrido).
- Capturas: `capturas/` (36 imágenes, 1920 × 1080 salvo las de otras resoluciones). Todos los datos de los prototipos son ficticios.

## 1. Diagnóstico de la plataforma actual

- **Arquitectura.** PHP sin framework; cada página arma `$contenido` y lo envuelve `layouts/app.php` (menú + barra). Sin paso de compilación. Producción (.70) coincide con el repositorio en los archivos revisados (`operacion/index.php`, `auth.php`, `sidebar.php`, `operacion-pendientes.js`).
- **Permisos.** Una sola fuente: `usuario_modulos` (SQLite) leída por `hasModuleAccess()` / `moduleAccessLevel()`; `admin_ti` ve todo. Las páginas protegidas llaman a `requireModuleAccess()` al inicio. El catálogo está en `config/modulos.php` (22 claves).
- **Inicio (Operación).** Ya filtra en el servidor: cada indicador se calcula solo si el usuario tiene la clave, y las consultas a las API no se ejecutan sin ella. El problema no es que falte el filtro, sino **qué clave usa** (ver punto 2).
- **Estilos.** Tres hojas grandes (`main.css` 2.101 líneas, `admin-formularios.css` 3.562, `formularios.css` 1.313). Hay tokens (`--bg`, `--card`, `--primary`…), pero conviven con cerca de 690 colores escritos a mano, y el tema claro se resuelve con bloques de sobrescritura al final de cada archivo. Cada módulo nuevo ha ido agregando su propio bloque (`et-`, `pr-`, `pc-`, `ins-`…).
- **Git.** `main` local va 7 commits adelante de GitHub (Etiquetas SAP); la integración sigue pendiente de aprobación. `seguridad-fase2` es una rama en curso de octubre, sin publicar.

## 2. Causa raíz: indicadores de Guardias a quien no corresponde

Reproducido en local con el mismo código de producción.

1. En `modules/operacion/index.php` (línea 19) los indicadores y gráficos de Guardias se muestran si el usuario tiene **`rrhh` o `datos`**:
   `$verRecorridos = hasModuleAccess('rrhh') || hasModuleAccess('datos');`
2. `datos` es la clave «Centro de Control». Su enlace se quitó del menú lateral en agosto, pero la clave sigue otorgada: **19 usuarios la tienen, 15 de ellos activos y sin RRHH**.
3. El usuario afectado tiene Logística y Etiquetas SAP, **y además `datos` y `exportaciones`**. Como esas dos no aparecen en el menú, parece que solo tuviera dos módulos.

Es decir: el filtro funciona, pero obedece a un permiso «invisible». Un usuario de prueba con solo Logística + Etiquetas SAP no ve nada de Guardias; al agregarle `datos`, aparecen el indicador y los dos gráficos (captura `actual_usuario_logistica_etiquetas_oscuro.png`).

Con esa misma clave el usuario también puede abrir por URL directa `/modules/datos/guardias/` (listado completo de recorridos) y `/modules/datos/reportes/`.

### Otras exposiciones y desajustes encontrados

| # | Hallazgo | Gravedad |
|---|---|---|
| 1 | `datos`, `exportaciones` y `reportes` están otorgadas a 17–21 usuarios y no tienen enlace en el menú: permisos que nadie ve ni administra. | Alta |
| 2 | «Accesos rápidos» de Operación es una lista fija de 6 áreas. Faltan Etiquetas SAP, Control de Insumos, Portal SAP, Prevención y Documentación: el menú y el inicio no están sincronizados. | Media |
| 3 | Desarrollo, Pilas Cartulina, Moldes y Desgaje consultan `api.faret.cl/formularios` desde el navegador, sin sesión del portal. Ocultar el indicador en Operación no impide la consulta directa a esa API. Es deuda conocida (rama `seguridad-fase2`). | Alta, fuera del alcance de la corrección rápida |
| 4 | `modules/dashboard/` y `modules/en-proceso/` no piden sesión. Solo muestran enlaces estáticos, sin datos. | Baja |
| 5 | Novedades: el filtro por rol y módulo funciona. Sin hallazgos. | — |
| 6 | No se encontraron páginas con datos sin guardia: las 4 que solo piden sesión (Operación, Perfil, hub de Moldes, inicio de Portal SAP) filtran cada sección con `hasModuleAccess`. | — |

## 3. Propuesta de solución de seguridad (publicable sin el rediseño)

Sin tablas nuevas ni cambios de arquitectura; todo sobre `hasModuleAccess`.

1. **Guardias solo con `rrhh`.** En Operación, `$verRecorridos = hasModuleAccess('rrhh')`. `modules/datos/guardias/` pasa a exigir `rrhh` (hoy `datos`).
2. **Un registro único de módulos para menú e inicio.** Ampliar `config/modulos.php` con lo que hoy está repartido (URL, descripción, acciones frecuentes). El menú lateral, «Mis aplicaciones» y los accesos rápidos se generan de ese mismo arreglo, filtrado por `hasModuleAccess`. Así no pueden desincronizarse.
3. **Cada bloque del inicio declara su clave.** Indicadores, gráficos, pendientes y alertas pasan por una sola función (`inicioBloquesVisibles()`), que no ejecuta la consulta si falta el permiso. Sin módulos con indicadores, la sección no se dibuja.
4. **Permisos invisibles.** Decisión de TI (ver preguntas): retirar `datos` / `exportaciones` / `reportes` a quienes no correspondan, desde el panel de Usuarios. El panel mostrará qué da cada clave. No se modifica la base por fuera del panel.
5. **Peticiones directas.** Para las rutas del portal ya existe el control en servidor (302/403). Para la API de formularios, la solución es la capa intermedia de `seguridad-fase2`; se propone como etapa propia, después de esta corrección.

Archivos previstos: `modules/operacion/index.php`, `modules/datos/guardias/index.php`, `config/modulos.php`, `includes/sidebar.php`, `modules/admin/usuarios/*` (solo textos). Reversión: restaurar esos archivos desde el respaldo.

## 4. Auditoría visual y de experiencia

- **Fondo decorativo.** La fotografía compite con el contenido: baja el contraste del texto sobre ella y, al final de páginas largas, queda a la vista sin velo (se ve en las capturas del estado actual). Recomendación: eliminarla del área de trabajo; como máximo, usarla en el inicio de sesión.
- **Jerarquía.** En Operación, las novedades ocupan la primera pantalla completa; los pendientes quedan abajo. En un centro de trabajo el orden debe ser: lo que requiere atención → herramientas → comunicaciones.
- **Tarjetas.** Transparencias, bordes luminosos y degradados distintos por sección; títulos en negrita muy pesada. Se percibe como varias aplicaciones juntas.
- **Indicadores.** Con un solo indicador queda una tarjeta suelta y medio ancho vacío. Los gráficos de anillo se usan para datos con una sola categoría (369 de 369).
- **Navegación.** No hay migas de pan ni buscador global; el título de la barra es fijo («Portal Operacional Faret») y no dice dónde está el usuario.
- **Tablas y formularios.** Buenos en función, pero cada módulo define su propia variante de filtros, paginación y botones.
- **Temas.** El claro existe, pero está hecho con parches sobre el oscuro; cualquier color nuevo escrito a mano se rompe en uno de los dos.

## 5. Las tres propuestas

Las tres comparten estructura de datos, componentes y comportamiento por permisos; cambian la identidad, la navegación y la densidad. Contraste medido en ambos temas: texto principal 12,8–16,5 : 1; texto secundario 5,7–7,2 : 1; color de acento 5,4–7,1 : 1 (mínimo recomendado 4,5 : 1).

| | A — Dynamics Business | B — Odoo Enterprise | C — Workspace Corporate ERP |
|---|---|---|---|
| Navegación | Barra superior azul marino + menú horizontal | Barra superior + menú horizontal; inicio como rejilla de aplicaciones | Menú lateral grafito plegable + barra superior con buscador |
| Inicio | Titular, barra de acciones, «Actividades» en fichas de color | Íconos grandes de aplicaciones con contador; tablero debajo | «Requiere tu atención», aplicaciones, acciones frecuentes, comunicaciones |
| Paleta | Azul #0f6cbd, neutros cálidos | Ciruela #6a4c7d, íconos multicolor | Azul acero #1d5fa8, grafito #18222d, verde INNPACK solo como detalle |
| Tipografía | Segoe UI, títulos ligeros | Inter / Segoe UI | Segoe UI Variable (del sistema, sin descargas) |
| Forma | Esquinas rectas, muy denso | Redondeado, aireado | Intermedio (6–10 px), densidad media |
| Ventajas | Mucha información por pantalla; familiar para quien usa Microsoft | Muy fácil para usuarios con pocos módulos; atractivo | Escala a 20+ módulos; identidad propia; menor cambio de hábito |
| Desventajas | El menú horizontal no escala a 22 módulos con submenús; aspecto «Microsoft» | Un clic extra para trabajar; el ciruela no es de FARET; íconos multicolor difíciles de mantener coherentes | Menos «llamativa» que B en el primer vistazo |
| Complejidad | Media-alta: hay que rehacer la navegación | Alta: navegación y concepto de inicio nuevos | Media: conserva menú lateral, barra y `sidebar.js` |
| Impacto en la arquitectura | Reescribe `sidebar.php` y `sidebar.js` | Reescribe navegación e inicio | Solo cambia tokens y componentes; `layouts/app.php` se mantiene |

Vistas por propuesta (claro y oscuro): inicio con varios módulos, inicio con Logística + Etiquetas SAP, tabla, formulario. Para C además: usuario sin módulos, inicio de sesión, aviso de novedades, recorrido guiado, 2560 × 1440, 1366 × 768 y teléfono.

## 6. Recomendación: Propuesta C

- Es la única que conserva la navegación actual (menú lateral con submenús y modo plegado), que ya soporta los 22 módulos y seguirá soportando más.
- Toma de Dynamics el centro de trabajo por rol (pendientes arriba, acciones frecuentes) y de Odoo las tarjetas de aplicaciones, el panel de búsqueda con filtros y los estados del formulario.
- Se implementa cambiando tokens y componentes, sin tocar la lógica de los módulos.
- El usuario con dos módulos ve una página completa y profesional sin indicadores inventados; el usuario sin módulos ve una bienvenida con el botón para pedir acceso.

Mejoras incluidas en C: buscador global, selector de empresa en la barra, migas de pan, «Mi actividad reciente», tarjeta de soporte, tema elegido por el usuario (ya existe `workspace-theme` en el navegador; se conserva).

### Aviso de novedades y recorrido guiado

Mismo patrón que `faret-mantenimiento` (`frontend/src/novedades/`): aviso una vez por versión y por usuario, con los puntos filtrados por permiso, y botón «Ver recorrido» que resalta cada elemento con un anillo. Los pasos cuyo elemento no existe para ese usuario se omiten. Workspace ya tiene el aviso (`config/novedades_version.php` + `novedades-modal.js`); se le agrega el recorrido en JavaScript simple, sin dependencias, y un botón en la barra para volver a verlo.

## 7. Sistema de diseño (para C)

- Un archivo de tokens (`assets/css/tokens.css`): color por función (fondo, superficie, borde, texto, acento, estados), tipografía, espaciado (4/8/12/16/24/32), radios, sombras y densidad. Tema claro y oscuro definidos ahí, una sola vez.
- Un archivo de componentes (`assets/css/componentes.css`): botón, campo, tarjeta, indicador, tabla, panel de filtros, paginación, insignia, modal, aviso, estado vacío y de carga.
- Sin frameworks ni paso de compilación. Bootstrap Icons se mantiene.
- Migración gradual: los nombres de token actuales (`--bg`, `--card`, `--primary`…) se redefinen apuntando a los nuevos, de modo que las páginas existentes cambian de aspecto sin editarlas; luego se limpian los colores escritos a mano, módulo por módulo.
- **Impresión aislada:** `etiqueta-lote.js` dibuja la etiqueta en canvas y PDF con sus propias medidas; no depende del CSS del portal. Se agregará una prueba que compare el PDF Zebra (145 × 168 mm, márgenes 13/3) antes y después de cada etapa.

## 8. Plan por etapas

| Etapa | Contenido | Publicable por separado |
|---|---|---|
| 5 | Aprobación de TI: corrección de seguridad y propuesta visual | — |
| 6a | Corrección de seguridad (punto 3) + matriz de pruebas | Sí, primero |
| 6b | Tokens + barra, menú e inicio nuevos (propuesta elegida) | Sí |
| 6c | Componentes: tablas, filtros, formularios, modales, inicio de sesión | Sí, por grupos de módulos |
| 6d | Aviso de novedades con recorrido guiado | Sí |
| 6e | Limpieza de estilos duplicados por módulo | Sí, gradual |
| 7 | Paquete, respaldo y reversión de cada entrega (mismo procedimiento que Etiquetas SAP) | — |

### Matriz de pruebas (se ejecuta en 6a y se repite en cada entrega visual)

| Usuario | Menú | Inicio | URL directa a otro módulo | Novedades |
|---|---|---|---|---|
| Administrador TI | Todo | Todos los bloques | 200 | Todas |
| Logística + Etiquetas SAP | 2 entradas | 2 aplicaciones, acciones, sin indicadores ni gráficos | Guardias, Centro de Control, exportación: denegado | Generales + las de sus módulos |
| Solo Guardias (RRHH) | RRHH | Indicadores y gráficos de Guardias | Logística, Etiquetas: denegado | Generales + RRHH |
| Varios módulos | Los suyos | Solo bloques de sus módulos | Los no asignados: denegado | Según módulos |
| Sin módulos | Solo Inicio | Bienvenida + solicitar acceso | Todo denegado | Generales |
| Sin sesión | — | Redirige al inicio de sesión | 302 a login; `buscar.php`, `api.php`, exportaciones: sin datos | — |

Se comprueba en el HTML recibido (no solo en lo visible) que no venga ningún dato de módulos no autorizados, y que las consultas a las API no se ejecuten. Resoluciones: 1366 × 768, 1920 × 1080, 2560 × 1440 y teléfono.

## 9. Riesgos y reversión

| Riesgo | Mitigación |
|---|---|
| Usuarios que hoy usan Guardias mediante `datos` pierden esa vista | Listar antes a los 15 afectados y que TI decida a quién darle `rrhh` |
| Cambio de tokens altera páginas no revisadas | Capturas antes/después de cada módulo en ambos temas; publicar por grupos |
| Impresión de etiquetas | No depende del CSS; prueba automática del PDF en cada entrega |
| Caché del navegador con estilos antiguos | Versionar los archivos (`?v=`), como ya se hace |
| Desarrollos paralelos | Entregas pequeñas sobre `main`; no se tocan otras ramas |

Reversión: cada entrega son solo archivos del portal (.70), sin base de datos ni API. Se respalda antes y se restaura con el mismo script usado en Etiquetas SAP.

## Decisiones que necesito de TI

1. ¿Aprobada la corrección de seguridad (Guardias solo con `rrhh`)?
2. ¿Qué hacemos con `datos`, `exportaciones` y `reportes`: se retiran a quienes no correspondan o vuelven al menú?
3. ¿Qué propuesta visual seguimos (recomiendo C)? ¿Se elimina la fotografía de fondo?
4. ¿La capa de seguridad para la API de formularios se planifica como etapa siguiente?
