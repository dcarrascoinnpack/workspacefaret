# Control de Insumos - Fase 3: implementación, pruebas y paquete de publicación

Fecha: 2026-12-02. **PUBLICADO en producción el 2026-12-02** (ver «Resultado del despliegue»). SAP solo se lee, y solo a través de apifaret.

## Resultado del despliegue (2026-12-02)

| Paso | Quién | Resultado |
|---|---|---|
| SQL `00`–`03`, `05` en SAP_NEW (`formularios_db`) | TI, PowerShell + Kerberos | Respaldo verificado; tablas creadas; VERIFICACION APROBADA; permisos a `formularios_api_sql` sin avisos |
| API `.161` (DLL+PDB) | Claude, `desplegar_api_161.ps1` 15:10 | Hashes verificados; ~5 s fuera de línea; 5/5 pruebas HTTPS OK |
| Web `.70` (13 archivos) | Claude, `desplegar_web_70.ps1` 15:10 | 13/13 hashes verificados; 7/7 pruebas HTTPS OK |

Datos reales de producción: SQL Server 2016 SP2 (13.0.5108.50), compatibilidad 130, colación `Latin1_General_100_CI_AI_SC`. El usuario de la API es **`formularios_api_sql`** (`db_datareader` + `db_datawriter`; confirmado en `SqlServerConnection` de `.161`). Los scripts 02/03/05 se probaron además en una base local con compatibilidad 130 y esa colación.

**Respaldos para revertir**

- API: `\\192.168.1.161\C$\API WEB\api\_backup_deploy_insumos_20261202_151023`
- Web: `\\192.168.1.70\C$\Paginas Web\_backup_deploy_insumos_20261202_151058` (incluye `nuevos.txt`)
- Base: el `.bak` de `00_respaldo.sql` (solo referencia; para deshacer usar `04_rollback.sql`, nunca restaurar el `.bak`).

```powershell
cd C:\Users\dcarrasco\Desktop\Proyectos\workspacefaret\docs\control-insumos\publicacion
.\desplegar_web_70.ps1 -Accion Revertir -Respaldo "\\192.168.1.70\C$\Paginas Web\_backup_deploy_insumos_20261202_151058"
cd C:\Users\dcarrasco\Desktop\Proyectos\Formularios.Api\deploy-control-insumos
.\desplegar_api_161.ps1 -Accion Revertir -Respaldo "\\192.168.1.161\C$\API WEB\api\_backup_deploy_insumos_20261202_151023"
```

**Pruebas en producción (sin sesión y sin crear datos)**

- API: `publico/insumos` FARET/INNPACK → 200 `[]`; empresa inválida → 400; `capturas`, `stock`, `historial` sin firma → 401. POST público con insumo inexistente, empresa inválida, cantidad negativa o JSON roto → 400, sin crear filas.
- CORS: `workspace.faret.cl` permitido (GET y preflight POST); un origen ajeno no recibe `Access-Control-Allow-Origin`.
- Web: paneles → 302 a login; `api.php`/`sap.php` sin sesión → 401; `_api.php` → 404 con 0 bytes; formulario público → 200 con CSP, `no-store`, sin cookies ni enlaces. En Chrome móvil (390 px) carga sin errores de consola ni desborde y muestra «No hay insumos habilitados» (correcto: aún no se agregan insumos).
- Regresión API: catálogos, Gráfico, Estructural, Desgaje, CPM, Pilas Cartulina y Prevención responden como antes. Regresión web: inicio, login, formularios públicos y paneles protegidos sin cambios.
- Nota: IIS de `.70` agrega a todo el sitio `X-Frame-Options: SAMEORIGIN` y `Referrer-Policy: strict-origin-when-cross-origin`, que quedan junto a las cabeceras de la página. No afecta: `frame-ancestors 'none'` del CSP prevalece.

**No probado en producción (requiere sesión real):** las operaciones del panel. No se creó usuario de prueba ni datos de prueba, porque las tablas `ins_` no permiten borrar y quedarían permanentes. La primera prueba con sesión la hace `admin_ti` al dar de alta los insumos reales (Paso 4).

**Formulario público y QR**

- Enlace: `https://workspace.faret.cl/modules/insumos/captura/`
- QR: `docs/control-insumos/qr/qr_formulario_insumos.png` (corrección M, verificado al decodificar). Se generó en el PC de desarrollo; no se agregó ninguna dependencia al portal.

## Dictamen previo a la publicación

Las pruebas locales pasaron completas: 4 defectos encontrados y corregidos durante las pruebas (ver abajo), ninguno pendiente.

## Qué se construyó

**Formularios.Api** (`api/insumos/*`), archivos nuevos `Controllers/InsumosController.cs`, `Services/InsumosService.cs`, `Repositories/InsumosRepository.cs`, `DTOs/InsumosDto.cs`, `Settings/InsumosSettings.cs`; `Program.cs` +3 líneas de registro. Ningún otro controlador ni tabla cambió.

| Ruta | Acceso |
|---|---|
| `GET publico/insumos?empresa=` · `POST publico/capturas` | Público (formulario QR). Límite por IP configurable, campo trampa, idempotente por `claveEnvio`. |
| `GET insumos, capturas, salidas, stock, conciliaciones, historial` | Firmado por Workspace, nivel `ver` |
| `POST/PUT` de altas, aprobar/rechazar/editar capturas, editar/anular/marcar salidas, stock inicial, ajustes, conciliación | Firmado, nivel `gestionar` |

**Workspace** (módulo `insumos`, niveles `ver`/`gestionar`):

- `modules/insumos/index.php` — **Registro de consumos**: capturas de planta (aprobar con bodega/cantidad/fecha, editar, rechazar con motivo) y consumos registrados (editar, anular con motivo, marcar «en SAP», registro manual). Filtros empresa, producto/operador, fechas, estado; paginación en servidor. Botón «Enlace del formulario» para generar el QR.
- `modules/insumos/stock/index.php` — **Control de stock**: buscador SAP (código/descripción, con o sin stock, filtro de grupo), alta al control, stock inicial, ajustes con motivo, stock preliminar vs stock SAP por bodega, diferencia, conciliación manual, ubicaciones SAP, historial.
- `modules/insumos/captura/` — **formulario público** para teléfono, sin login: empresa, insumo (buscador), cantidad con unidad automática, operador, observación. Fecha y hora las pone el servidor.
- `modules/insumos/api.php` (puerta con lista blanca de rutas), `sap.php` (lectura apifaret en servidor), `_api.php` (firma HMAC, no accesible directo).
- `config/modulos.php` (+1 clave), `includes/sidebar.php` (+1 bloque con submenú), `assets/css/formularios/admin-formularios.css` (+bloque para campos de los modales, con modo claro), 4 JS en `assets/js/insumos/`.

## Seguridad del formulario público

- Página aislada: no usa el layout del portal, no inicia sesión PHP, no tiene enlaces, `Content-Security-Policy` restringe scripts al propio sitio y conexiones solo a `api.faret.cl`; `X-Frame-Options: DENY`, `noindex`.
- El navegador solo alcanza 2 endpoints públicos. Todo lo demás exige firma HMAC del servidor Workspace (probado: sin firma, firma de otra ruta, query alterada, nivel alterado, reloj vencido y clave errónea → 401; nivel `ver` intentando escribir → 403).
- Solo lista insumos **activos** de la empresa elegida; rechaza insumos de otra empresa o inactivos.
- Toda captura queda `PENDIENTE`: no descuenta stock hasta que alguien con `gestionar` la aprueba.
- Límite configurable por IP (`Insumos:MaxCapturasPorVentana`, `Insumos:VentanaMinutos`; por defecto 120 cada 10 min, pensado para varios operadores tras la misma IP). Cuenta también los intentos inválidos.
- Los datos SAP de un insumo los toma el servidor desde apifaret al agregarlo; el navegador no puede inyectarlos. La API key de apifaret y la clave de firma nunca llegan al navegador.

## Pruebas locales (LocalDB + API local + PHP :8080 + Playwright)

| Ámbito | Resultado |
|---|---|
| Captura pública (válida, reenvío misma clave → misma captura, otra empresa, inactivo, negativa, >6 decimales, demasiado grande, operador corto, honeypot, HTML como texto, límite 429) | OK |
| Aprobar (con cantidad/fecha/bodega), doble aprobación, editar/rechazar solo pendientes | OK |
| Salidas: editar con control de versión (conflicto si otro la cambió), anular, marcar en SAP, duplicado por clave | OK |
| Cálculo: 100 + 2,5 − 12 − 6 = 84,5; tras conciliar con SAP 90 absorbiendo 12 → 84; contra SAP real 2.232 → diferencia 0 | OK |
| SAP real (solo lectura, apifaret): búsqueda FARET/INNPACK, ficha, stock por bodega y ubicación | OK |
| Separación FARET/INNPACK (mismo código `2001001000060` en ambas, saldos independientes; operaciones cruzadas rechazadas) | OK |
| Permisos: anónimo → login/401; sin módulo → 403; `ver` no escribe; Origin ajeno → 403; rutas fuera de lista → 404; `_api.php` directo → 404 | OK |
| Absorbidas protegidas (API 409 y trigger en BD) | OK |
| `05_permisos.sql` (idempotente; DELETE y UPDATE de historial denegados) y `04_rollback.sql` con datos (se niega sin `@forzar`) | OK |
| Scripts de despliegue simulados contra copias locales: desplegar → verificar → revertir deja el sitio idéntico | OK |
| Regresión: páginas públicas, Operación, Perfil, menú; modo claro; móvil 390 px sin desborde | OK |

Defectos encontrados y corregidos en esta fase: listados de capturas/salidas fallaban (SQL concatenado sin espacio); reenvío de stock inicial daba un mensaje engañoso; en una comparación sin adoptar, la diferencia contaba como pendientes consumos ya marcados «en SAP»; los campos de texto de los modales no tenían estilo.

## Observaciones (no bloquean)

1. **IP real en producción:** el límite por IP usa la IP que ve IIS en `.161`. Si un proxy o NAT delante hace que todos lleguen con la misma IP, el límite pasa a ser global (120/10 min por defecto). Ajustable en `appsettings.json` sin recompilar.
2. **QR:** no se agregó ninguna librería. Generar la imagen QR externamente a partir del enlace que muestra el botón «Enlace del formulario» (`https://workspace.faret.cl/modules/insumos/captura/`). El formulario solo funciona si ese dominio es accesible desde los teléfonos (internet o wifi interna).
3. **Movimientos SAP:** apifaret no expone kárdex; el panel lo indica y no bloquea nada.
4. **Folios** `IS-` pueden saltar números (identidad SQL tras un envío duplicado rechazado). Es normal, no indica pérdida.
5. Desborde horizontal a ~1440 px: lo tienen **todos** los paneles admin del portal (`.admin-table { min-width:1100px }`). No se tocó por ser compartido.
6. `05_permisos.sql`: si `formularios_api_sql` resultara ser `db_owner`, el DENY DELETE no aplica; el script lo avisa.

## Publicación (solo con autorización)

### Paso 1 — TI en SAP_NEW (192.168.1.230), Escritorio Remoto con `AD\Administrador`

Copiar `docs/control-insumos/sql/00`–`05` a `C:\Temp\control-insumos\` y ejecutar en cmd, revisando cada salida:

```bat
cd /d C:\Temp\control-insumos
sqlcmd -S localhost -E -d formularios_db -I -b -i 00_respaldo.sql -o 00.log & type 00.log
sqlcmd -S localhost -E -d formularios_db -I -b -i 01_validacion_previa.sql -o 01.log -W -s"|" & type 01.log
sqlcmd -S localhost -E -d formularios_db -I -b -i 02_crear_tablas.sql -o 02.log & type 02.log
sqlcmd -S localhost -E -d formularios_db -I -b -i 03_verificacion.sql -o 03.log -W -s"|" & type 03.log
sqlcmd -S localhost -E -d formularios_db -I -b -i 05_permisos.sql -o 05.log -W -s"|" & type 05.log
```

Seguir solo si: `00` «Respaldo verificado», `01` sin ERROR/YA EXISTE, `02` «estructura ins_ lista», `03` «VERIFICACION APROBADA», `05` «PERMISOS APLICADOS» sin AVISO. Si `05` dice que no existe `formularios_api_sql`, informar el nombre real del usuario de la API (no adivinar).

Permisos mínimos que otorga `05` a `formularios_api_sql`: SELECT/INSERT/UPDATE en `ins_insumos`, `ins_stock_base`, `ins_conciliaciones`, `ins_capturas`, `ins_salidas`; SELECT/INSERT en `ins_historial`; SELECT en `ins_v_stock_preliminar`; DENY DELETE en todas y DENY UPDATE en `ins_historial`.

### Paso 2 — API en `.161` (desde el PC con acceso a `\\192.168.1.161\C$`)

```powershell
cd C:\Users\dcarrasco\Desktop\Proyectos\Formularios.Api\deploy-control-insumos
.\desplegar_api_161.ps1 -Accion Revisar
.\desplegar_api_161.ps1 -Accion Desplegar
```

Cambia solo `Formularios.Api.dll` y `.pdb` (hashes en `manifiesto_api.txt`), con respaldo verificado y `app_offline.htm` (~20 s fuera de línea solo en `/formularios`). No toca `appsettings.json`: la clave `PrevencionSecurity:SigningKey` ya existe (Extintores). Opcional, para cambiar el límite: agregar `"Insumos": { "MaxCapturasPorVentana": 120, "VentanaMinutos": 10 }` y reciclar el pool.

### Paso 3 — Web en `.70`

```powershell
cd C:\Users\dcarrasco\Desktop\Proyectos\workspacefaret\docs\control-insumos\publicacion
.\desplegar_web_70.ps1 -Accion Revisar
.\desplegar_web_70.ps1 -Accion Desplegar
```

13 archivos (3 modificados, 10 nuevos; CRLF; hashes en `manifiesto_web.txt`). Se detiene si producción difiere de la línea base o si `config/secrets.php` no define la clave de firma (sin mostrar su valor).

### Paso 4 — Habilitar

En Administración → Usuarios, asignar el módulo «Control de Insumos» (`gestionar` a quien aprueba/concilia, `ver` a quien solo consulta). Agregar los insumos desde «Control de stock → Buscar en SAP», fijar su stock inicial, generar el QR.

### Reversión

- Web: `.\desplegar_web_70.ps1 -Accion Revertir -Respaldo "<carpeta _backup_deploy_insumos_... que informó el despliegue>"`
- API: `.\desplegar_api_161.ps1 -Accion Revertir -Respaldo "<carpeta>"`
- Base: `04_rollback.sql` (se niega si hay datos; nunca restaurar el `.bak` sobre `formularios_db`).

Orden inverso: web → API → base.
