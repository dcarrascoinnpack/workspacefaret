# Workspace Corporate ERP — implementación local (2026-12-03)

Estado: **implementado y probado en local. NO publicado, sin push.** Producción (.70) no se tocó; solo se leyó para confirmar que la base de los paquetes coincide.

- Antes y después, con capturas reales: abrir `docs/rediseno-workspace/antes_despues.html` (botón para cambiar de tema).
- Paquetes de publicación: `docs/rediseno-workspace/publicacion/`.
- Usuarios afectados por la restricción de Guardias: `docs/rediseno-workspace/impacto_guardias_usuarios.txt` (archivo local, no se versiona porque contiene nombres).

## Dictamen

| Paquete | Dictamen | Condición |
|---|---|---|
| `1_seguridad` (5 archivos) | **APTO** | Que TI revise antes la lista de usuarios afectados (abajo). |
| `2_rediseno` (13 archivos) | **APTO con una condición** | Hacer, apenas se publique, una pasada con sesión real que incluya un guardado en Desarrollo y en Moldes (ver «No probado»). |

## Qué se implementó

| Bloque | Commit | Contenido |
|---|---|---|
| A. Seguridad | `2e6a38f`, `9873289` | Guardias solo con RRHH (inicio y `modules/datos/guardias/`). Registro único de aplicaciones para menú e inicio. El hub «Centro de Control» ya no muestra el enlace a Guardias sin RRHH. |
| B. Sistema visual | `ddbb07f` | Paleta, radios y sombras centralizados al inicio de `main.css`. Menú lateral grafito en ambos temas, barra superior nueva, sin fotografía de fondo. |
| C. Inicio y login | `8e159f9` | Inicio por permisos: «Requiere tu atención», «Mis aplicaciones», «Acciones frecuentes», resumen de módulos, comunicaciones y soporte. Estado para usuario sin módulos. Pantalla de inicio de sesión nueva. |
| D. Módulos | `63fac88` | Superficies, radios y botones de los paneles administrativos alineados al sistema. Sin cambios en colores de estado. |
| E. Novedades y recorrido | `1255e55`, `69f76a8` | Aviso por versión con botón «Ver recorrido». El recorrido omite los pasos que el usuario no tiene. Se puede reabrir desde la barra (estrella) o desde el inicio. |
| F. Publicación | `b0a613c` + esta carpeta | Versión en `main.css` para evitar caché; paquetes, manifiestos y script. |

**No se modificó ninguna lógica de módulo.** Archivos tocados fuera de estilos: `includes/auth.php` (3 funciones nuevas de lectura), `includes/sidebar.php` (condiciones de primer nivel), `includes/topbar.php`, `layouts/app.php` (1 línea), `modules/operacion/index.php`, `modules/datos/{index,guardias/index,reportes/index}.php`, `auth/login.php` y `auth/cambiar-password.php` (solo marcado), `config/aplicaciones.php` (nuevo), `config/novedades_version.php`, `assets/js/novedades-modal.js`, `assets/js/recorrido.js` (nuevo). Ningún JavaScript de módulo, ruta, parámetro, contrato de API, consulta ni sesión cambió.

### Elementos del prototipo que no se incorporaron (no existe la función real)

- **Buscador global** y **selector de empresa** en la barra: requieren backend nuevo. Pendiente, con propuesta aparte.
- **«Mi actividad reciente»**: no hay registro de actividad por usuario. No se muestra.
- **«Personalizar»** el inicio y **«Solicitar acceso»** por correo: sin función real; el panel de soporte enlaza a «Mi perfil» y a las novedades.

## Seguridad: impacto antes de publicar

Al publicar `1_seguridad`, **15 usuarios activos** que tienen «Centro de Control» y no tienen RRHH dejan de ver Guardias (indicador y gráficos del inicio, y el listado `/modules/datos/guardias/`): 7 de rol Administrativo, 6 de Diseño y 2 de Planificación. Hay además 1 inactivo. No se quitó ni modificó ningún permiso: quien deba seguir viendo Guardias necesita que TI le asigne RRHH en el panel de Usuarios. Los 2 usuarios con RRHH y los administradores no cambian.

Las claves «Centro de Control», «Exportaciones» y «Reportes» siguen asignadas y sin enlace en el menú. Qué hacer con ellas sigue siendo decisión de TI.

## Pruebas realizadas

Todas en local, con Playwright, sobre el código real y una base de usuarios local de prueba. Las consultas a las API fueron solo lecturas; cualquier petición que no fuera GET se bloqueó (no hubo ninguna).

1. **Permisos, 6 perfiles × 11 páginas** (administrador, Logística + Etiquetas + Centro de Control, Logística + Etiquetas, solo RRHH, sin módulos, sin sesión): todas las respuestas son las esperadas. Guardias, su listado y su exportación quedan denegados para todo perfil sin RRHH. Sin sesión, ninguna página entrega contenido. En el HTML del inicio de un perfil sin RRHH no viaja ningún dato de recorridos.
2. **Sincronía menú–inicio:** `php tests/aplicaciones_test.php` → 11 aplicaciones, sin fallas. `php tests/sap_ui_test.php` → 85 pruebas, 0 fallas.
3. **Antes y después, 41 páginas × 2 temas** (Desarrollo Gráfico y Estructural, Moldes, Logística, Insumos, Etiquetas, Pilas, Prevención, Desgaje, RRHH, Mejora Continua, Portal SAP, administración, perfil, formularios públicos):
   - mismas filas en todas las tablas;
   - cero errores de JavaScript antes y después;
   - **colores con significado** (insignias de estado y prioridad, filas resaltadas, segmentos de los gráficos): idénticos en ambos temas. La única insignia que dependía del color corporativo (azul) se fijó a su valor original. Las únicas diferencias que quedan son grises neutros decorativos en Portal SAP y Perfil.
4. **Etiquetas SAP:** búsqueda por pre-ingreso, vista previa y PDF de 21 etiquetas en ambos temas. El PDF es **idéntico** al generado en producción el día de la publicación (mismos textos, posiciones y QR): 145 × 168 mm, 13 / 3 / 0, sin marcas, QR leído a 203 dpi. Los archivos del módulo no tienen cambios.
5. **Otros imprimibles** (Moldes, Salida de Mercadería, Pilas): generan su propia ventana con estilos propios; no dependen de los estilos del portal y sus archivos no cambiaron.
6. **Novedades y recorrido:** el aviso abre una vez por versión; «Ver recorrido» muestra 7 pasos al usuario con varios módulos y 5 al de Logística + Etiquetas. Teclado: Esc, flechas y Tab.
7. **Resoluciones:** 1366 × 768, 1920 × 1080, 2560 × 1440 y teléfono (390 px), sin desbordes. Menú plegado y menú móvil funcionan. Mejora colateral: las tablas muy anchas (Control de Moldes) ahora se desplazan dentro de su marco y no desplazan toda la página; los encabezados fijos se conservan.

### No probado (y por qué)

- **Guardados reales** (crear, editar, cambiar estado, reabrir, firmar): en local no hay sesión de producción y no corresponde escribir datos reales. Los archivos que hacen esos guardados no se modificaron, pero no se ejercitaron.
- **Inicio de sesión de punta a punta por HTTP:** se revisó la pantalla y que el formulario conserva los mismos campos y destino; el envío real no se ejecutó.
- **Formularios móviles de captura** (solicitudes, desgaje, pilas, insumos): conservan su estilo propio. Se comprobó que cargan sin errores y sin cambios de color; no se rediseñaron.

## Paquetes y reversión

Base verificada hoy contra producción: los 15 archivos que se modifican están iguales a `cbdb5e9`, y los 2 nuevos no existen.

| Paquete | Archivos | Depende de |
|---|---|---|
| `1_seguridad` | `config/aplicaciones.php` (nuevo), `includes/auth.php`, `includes/sidebar.php`, `modules/datos/guardias/index.php`, `modules/operacion/index.php` | — |
| `2_rediseno` | `assets/css/{main,auth/auth,formularios/admin-formularios}.css`, `assets/js/{novedades-modal,recorrido}.js`, `auth/{login,cambiar-password}.php`, `config/novedades_version.php`, `includes/topbar.php`, `layouts/app.php`, `modules/datos/{index,reportes/index}.php`, `modules/operacion/index.php` | `1_seguridad` |

```powershell
cd docs\rediseno-workspace\publicacion
.\desplegar_web_70.ps1 -Paquete 1_seguridad -Accion Revisar     # solo lectura
.\desplegar_web_70.ps1 -Paquete 1_seguridad -Accion Desplegar
.\desplegar_web_70.ps1 -Paquete 2_rediseno  -Accion Revisar
.\desplegar_web_70.ps1 -Paquete 2_rediseno  -Accion Desplegar
# Reversión: primero 2_rediseno y después 1_seguridad, cada uno con la carpeta de respaldo que informa el script
.\desplegar_web_70.ps1 -Paquete 2_rediseno -Accion Revertir -Respaldo "<carpeta>"
```

- Solo archivos del portal: sin base de datos, sin API, sin reinicio.
- `auth/setup.php` **no va en el paquete**: no existe en producción (se retiró tras la configuración inicial) y no debe volver.
- Los paquetes se regeneran con `python docs/rediseno-workspace/publicacion/armar_paquetes.py 2e6a38f <commit final>`.

## Riesgos y pendientes

| Tema | Detalle |
|---|---|
| Usuarios que pierden la vista de Guardias | 15 activos; requiere decisión de TI antes de publicar `1_seguridad`. |
| Guardados no ejercitados | Hacer la pasada con sesión real justo después de publicar; la reversión es inmediata. |
| Caché del navegador | `main.css` lleva versión; las demás hojas se revalidan solas. Si alguien ve estilos mezclados, Ctrl + F5. |
| Permisos sin enlace en el menú | «Centro de Control», «Exportaciones», «Reportes»: decisión pendiente. |
| API de formularios sin sesión | Fuera de alcance de esta etapa (rama `seguridad-fase2`). Propuesta aparte. |
| Limpieza de colores escritos a mano | Quedan en las hojas de módulos. Se puede hacer por módulo, sin urgencia. |
| Git | 9 commits locales nuevos sobre los 7 de Etiquetas SAP; `main` va 16 adelante de GitHub. Sin push. |

## Validación final previa a publicación (2026-12-03)

Sin cambios de código ni visuales respecto de lo ya informado. Nada publicado, sin push, sin cambios en asignaciones.

### Alcance real del permiso RRHH

RRHH no es un permiso de solo consulta. Habilita:

| Página | Qué permite |
|---|---|
| `/modules/rrhh/` y `/modules/rrhh/guardias/` | Entrada al área |
| `/modules/rrhh/guardias/registros/` | Listado de recorridos |
| `/exports/guardias/recorridos-excel.php` | Exportar recorridos a Excel |
| `/modules/rrhh/guardias/usuarios/` | **Administrar los usuarios de la aplicación de Guardias: crear, activar, desactivar, cambiar contraseña y eliminar** (sin distinción de nivel) |
| `/modules/datos/guardias/` e inicio | Consulta de recorridos e indicadores (tras esta corrección) |

**Recomendación:** no asignar RRHH a los 15 usuarios afectados solo para que consulten recorridos. Publicar la restricción tal como está; si TI define que alguno necesita esa consulta, tratarlo como un cambio aparte (un permiso de solo lectura), fuera de esta actualización. Hoy tienen RRHH 2 usuarios activos (ambos de rol RRHH).

La lista con usuario, rol y permisos está en `impacto_guardias_usuarios.txt` (local, sin versionar).

### Pruebas funcionales adicionales (entorno aislado)

1. **Inicio y cierre de sesión, de punta a punta**, con un usuario de prueba en la base local (creado y eliminado en la prueba): sin sesión redirige al login; clave incorrecta y campos vacíos muestran su mensaje; con clave correcta entra y respeta el destino pedido; el inicio muestra solo sus 2 aplicaciones y ningún dato de Guardias; Guardias, Desarrollo y Usuarios quedan denegados; al cerrar sesión, la cookie anterior deja de servir.
2. **Guardados, prueba diferencial.** El mismo guion se ejecutó sobre el código anterior y el nuevo. Las lecturas fueron reales; **toda escritura se interceptó en el navegador y se respondió con un éxito simulado, así que nada llegó a producción**. Se compararon botones visibles, validaciones y la petición que arma cada pantalla.

| Flujo | Resultado (idéntico antes y después) |
|---|---|
| Diseño Gráfico, formulario | Validación con campos vacíos: 5 obligatorios, no envía. |
| Diseño Gráfico, cambio de estado | `PUT solicitudes/{id}/estado` con estado, usuario, observación, editor y complejidad. |
| Diseño Estructural, formulario | Validación de obligatorios; con «Perfil = Sí» y sin foto aparece el aviso exacto «NO SE PUEDE GENERAR LA SOLICITUD POR QUE FALTA LA FOTO» y no envía. |
| Diseño Estructural, cambio de estado | `PUT solicitudes-estructural/{id}/estado`, incluido el asignador de plano. |
| Perfiles y Moldes | Crear (`POST cpm/perfiles`) y editar (`PUT cpm/perfiles/{id}`). |
| Registro de Molde | Crear y editar (`prm/registros`). |
| Control de Moldes | Crear y editar (`com/registros`). |
| Stock de Moldes | Crear y editar (`mre/registros`). |
| Salida de Mercadería | Validación (14 obligatorios) y `POST salida-mercaderia/registros`. |

En todos: mismos botones visibles, mismos mensajes, misma petición, botón de guardar sin elementos encima y cero errores de JavaScript.

### Pendientes de aceptación operacional (no se pueden probar de forma segura en local)

No existe un backend de pruebas aislado: la API local de formularios apunta a la base productiva, por lo que no se ejecutó ningún guardado real.

- Crear una solicitud real en Diseño Gráfico y en Estructural (incluida una de Perfil con foto), con adjuntos, PDF y correo.
- Reabrir una solicitud y revisar su historial.
- Guardar y editar un registro real en cada pantalla de Moldes.
- Firmas: recepción de Pilas Cartulina y registro de Desgaje.
- Aprobar una captura de Insumos e inspeccionar un extintor.
- Imprimir una etiqueta en la Zebra desde producción con el diseño nuevo.

Sugerencia: que cada área haga su primer guardado normal del día tras la publicación y avise si nota algo distinto. La reversión toma segundos.

### Compatibilidad entre paquetes (simulada sobre una copia de los archivos de producción)

| Paso | Resultado |
|---|---|
| Revisar `1_seguridad` sobre producción | Sin problemas |
| Revisar `2_rediseno` antes del 1 | Se niega (base distinta en `modules/operacion/index.php`): no se puede publicar en orden equivocado |
| Publicar 1 | Archivos = commit `2e6a38f` |
| Revisar 2 sobre el estado resultante | Sin problemas |
| Publicar 2 | Los 17 archivos = commit `69f76a8` |
| Revertir solo 2 | Vuelve exactamente al estado tras 1 |
| Revertir 1 | Vuelve exactamente a producción |

Único archivo compartido: `modules/operacion/index.php` (el paquete 2 espera la versión que deja el 1).

### Git

`main` va 16 commits adelante de `origin/main`, en avance directo. Incluye Etiquetas SAP: sus archivos en `main` son idénticos a los publicados en producción. Sin push ni cambios en ramas remotas.

### Dictamen final

- `1_seguridad`: **APTO**.
- `2_rediseno`: **APTO**, con los pendientes de aceptación operacional indicados.

## Cierre de jornada 2026-12-03 y punto de retoma

**Estado al cierre:**
- Etiquetas SAP: publicado y operativo (API .161 por TI, web .70). apifaret sigue en Shadow; Enforce es otra etapa.
- Propuesta C (Workspace Corporate ERP) aprobada e implementada en local, temas claro y oscuro.
- Corrección de seguridad del Dashboard (Guardias solo con `rrhh`) implementada, en paquete separado.
- Lógicas de negocio, backend, contratos API y arquitectura sin cambios. Colores funcionales de Diseño Gráfico, Estructural y Moldes preservados (verificado antes/después).
- 15 usuarios activos con `datos` y sin `rrhh` dejan de ver Guardias (lista nominal solo en local, sin versionar: `impacto_guardias_usuarios.txt`). No se modificaron permisos.
- Paquetes verificados contra el código commiteado (hash idéntico): `publicacion/1_seguridad` (5 archivos, APTO) y `publicacion/2_rediseno` (13 archivos, APTO con aceptación operacional pendiente).
- Nada publicado hoy. `main` sincronizado con GitHub en el commit de cierre.

**Retomar el 2026-12-04 exactamente aquí:** publicar `1_seguridad`, verificar, y solo después publicar `2_rediseno`.

```powershell
cd "C:\Users\dcarrasco\Desktop\Proyectos\workspacefaret\docs\rediseno-workspace\publicacion"
# Etapa 1: seguridad
.\desplegar_web_70.ps1 -Paquete 1_seguridad -Accion Revisar     # solo lectura: la base de .70 debe coincidir con el manifiesto
.\desplegar_web_70.ps1 -Paquete 1_seguridad -Accion Desplegar   # respalda, copia, verifica hash, informa carpeta de respaldo
#   Verificar por HTTPS: login OK; usuario con datos sin rrhh NO ve Guardias en Operación ni en /modules/datos/guardias/;
#   usuario con rrhh sí lo ve; resto de aplicaciones visibles según permisos.
# Etapa 2: rediseño (se niega a aplicarse si falta la etapa 1)
.\desplegar_web_70.ps1 -Paquete 2_rediseno -Accion Revisar
.\desplegar_web_70.ps1 -Paquete 2_rediseno -Accion Desplegar
#   Verificar por HTTPS: login con panel lateral, Operación (centro de rol), ambos temas, aviso de novedades
#   + recorrido, colores de estado en Diseño/Estructural/Moldes, Etiquetas SAP.

# Reversión (orden inverso, con la carpeta que informó cada Desplegar)
.\desplegar_web_70.ps1 -Paquete 2_rediseno -Accion Revertir -Respaldo "\192.168.1.70\C$\Paginas Web\_backup_deploy_2_rediseno_<fecha>"
.\desplegar_web_70.ps1 -Paquete 1_seguridad -Accion Revertir -Respaldo "\192.168.1.70\C$\Paginas Web\_backup_deploy_1_seguridad_<fecha>"
```

**Después de publicar:** aceptación operacional (sección anterior) y decisiones de TI pendientes: destino de `datos`/`exportaciones`/`reportes`, permiso de solo consulta para Guardias, integración Git de apisapfaret.

## Publicación 2026-12-04 (cerrada)

Autorizada por el usuario y ejecutada con `desplegar_web_70.ps1`, en orden:

| Etapa | Revisión previa | Archivos | Pruebas HTTPS | Respaldo en .70 |
|---|---|---|---|---|
| `1_seguridad` | 0 problemas | 5, hash verificado | 10/10 OK | `_backup_deploy_1_seguridad_20261204_073807` |
| `2_rediseno` | 0 problemas | 13, hash verificado | 10/10 OK | `_backup_deploy_2_rediseno_20261204_073827` |

- Sin errores PHP en páginas públicas; el login sirve el panel lateral (`auth-split`).
- Validación con sesión real y aprobación final: usuario, 2026-12-04. Actualización cerrada.
- Reversión: comandos de la sección anterior con esas carpetas (primero 2, luego 1).
- Siguen pendientes las decisiones de TI indicadas arriba.
