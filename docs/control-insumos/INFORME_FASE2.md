# Control de Insumos - Fase 2: validacion SQL

Fecha: 2026-12-02. **Nada se ejecuto en produccion.** Reemplaza las secciones 2, 3 y 6 de `INFORME_FASE1.md` (el inventario SAP de la seccion 1 sigue vigente).

## Dictamen: APTO para crear las tablas, con una condicion

Condicion: `01_validacion_previa.sql` debe salir limpio en `formularios_db` de SAP_NEW. Esa base **no pude consultarla** (mi usuario de lectura no la ve), por lo que su version exacta, compatibilidad, colacion, objetos existentes y permisos no estan verificados. La instancia es SQL Server 2019 (verificado desde la base SAP del mismo servidor).

APTO se refiere solo a crear la estructura. El modulo aun no funcionara: faltan permisos para `formularios_api`, API y pantallas.

## Correcciones respecto de la Fase 1

| Problema en la version anterior | Correccion |
|---|---|
| Una base nueva absorbia automaticamente toda salida anterior, aun pendiente en SAP | Solo se absorbe una salida marcada `contabilizada_sap` y elegida al conciliar (`absorbida_base_id`) |
| Stock sin bodega | Foto base, salidas y conciliaciones por empresa + insumo + bodega |
| Ajustar reemplazaba la base | Ajuste = fila `AJUSTE` con signo y motivo obligatorio sobre la foto vigente |
| Se podia mezclar una salida FARET con un insumo INNPACK | FK compuestas (empresa, insumo, bodega) |
| Doble clic en ajuste o conciliacion duplicaba | `clave_envio` unico en capturas, salidas, ajustes y conciliaciones |
| Editar una salida ya conciliada descuadraba sin aviso | Trigger `ins_tr_salidas_absorbidas` la congela |
| Creacion por lotes separados (podia quedar a medias) | Un lote, una transaccion, todo o nada |
| El script podia correrse en otra base | Aborta si la base no es `formularios_db` |
| Sin filtro comun de grupos (los codigos difieren por empresa) | `grupo_tipo`: INSUMOS, SEMIELABORADOS, TERMINADOS, PAPELES, OTRO |
| Campos de lote | Eliminados (no se registran lotes) |

## Estructura definitiva (6 tablas, 1 vista, 1 trigger)

| Objeto | Contenido principal |
|---|---|
| `ins_insumos` | empresa, item_code, descripcion, grupo_tipo, grupo SAP, familia (libre, todas las familias), unidad, activo |
| `ins_stock_base` | empresa, insumo, bodega, tipo (INICIAL/CONCILIACION/AJUSTE), cantidad, base_id, vigente, motivo |
| `ins_conciliaciones` | stock_sap, stock_preliminar, salidas_pendientes, diferencia (calculada), base nueva |
| `ins_capturas` | formulario publico: insumo, cantidad, operador, observacion, estado, revisor, IP |
| `ins_salidas` | folio IS-000001, bodega, cantidad, estado, contabilizacion SAP, absorcion, rowversion |
| `ins_historial` | auditoria JSON |
| `ins_v_stock_preliminar` | saldo por empresa + insumo + bodega |

**Saldo** = foto vigente + sus ajustes - salidas registradas no absorbidas. Sin foto base el saldo es NULL, pero las salidas se siguen viendo.
**Diferencia de conciliacion** = stock SAP - salidas aun no contabilizadas - saldo preliminar.

### Reglas que la base NO impone (las debe cumplir la API)

1. Crear salida desde captura solo si pasa de PENDIENTE a APROBADA en la misma transaccion, con permiso `gestionar`.
2. Ajustes solo sobre la foto vigente; absorber solo hacia una foto (no hacia un ajuste).
3. Conciliar en una transaccion con bloqueo de la foto vigente (`UPDLOCK, HOLDLOCK`).
4. Absorber unicamente las salidas que el usuario confirme que ya estan en el stock SAP leido.
5. Escribir `ins_historial` en la misma transaccion; no borrar filas.
6. Editar salidas comprobando `version_fila`. `OUTPUT` sobre `ins_salidas` en UPDATE necesita `INTO` (por el trigger).

### Limite de envios (configurable, sin tabla)

Se configurara en `appsettings.json` de la API (envios maximos por IP y ventana de tiempo), con valor holgado porque varios operadores comparten IP. El indice `(ip_origen, creado_en)` ya lo soporta. Faltan los valores.

## Pruebas

Entorno: SQL Server **LocalDB 15.0.2000.5** (2019, Express), instancia temporal ya eliminada. Cliente .NET (equivalente a SSMS en `QUOTED_IDENTIFIER`).

Aprobadas:
- Validacion previa, creacion, verificacion (6 tablas, 9 FK, 13 CHECK, 9 UNIQUE, 9 indices, vista, trigger).
- Idempotencia (segunda ejecucion sin errores).
- 30 de 30 pruebas funcionales (`sql/pruebas/pruebas_aisladas.sql`): saldo por bodega, edicion, anulacion, ajuste, conciliacion sin doble descuento, captura sin descuento y 18 rechazos de integridad.
- Repetido en colaciones CP850_CI_AS (compat. 100), Modern_Spanish_CI_AS (150) y CP1_CS_AS (130).
- Atomicidad: error provocado en la ultima tabla, quedaron 0 objetos.
- Rollback: se niega con datos, funciona forzado, es repetible y no toca otras tablas.
- Guarda de base equivocada en creacion y rollback.
- Respaldo + `RESTORE VERIFYONLY` (indicando `@carpeta_manual`; LocalDB no tiene carpeta por defecto).

Pendientes:
- Ejecucion en `formularios_db` real (edicion, colacion, permisos, triggers de base existentes).
- SSMS y `sqlcmd` ODBC (el sqlcmd de este PC no conecta a LocalDB).
- Concurrencia real (dos conciliaciones simultaneas) y rendimiento con volumen.
- Restauracion completa del respaldo (solo se verifico el archivo).
- Permisos de `formularios_api` (script aparte, junto con la API).

La interferencia con otros modulos es nula por diseno: solo objetos `ins_`, sin FK hacia tablas ajenas y sin escribir en `correlativos_formularios`. La seccion de colisiones de `01` lo confirma en el servidor.

## Archivos (`docs/control-insumos/sql/`)

`00_respaldo.sql`, `01_validacion_previa.sql`, `02_crear_tablas.sql`, `03_verificacion.sql`, `04_rollback.sql`, `pruebas/pruebas_aisladas.sql` (**no copiar a produccion**; se niega a correr fuera de LocalDB).

## Ejecucion por TI (solo tras autorizacion)

1. Escritorio Remoto a 192.168.1.230 con `AD\Administrador`.
2. Copiar los 5 scripts `00` a `04` a `C:\Temp\control-insumos\`.
3. Abrir **Simbolo del sistema** (cmd) y ejecutar **uno por uno**, revisando cada salida antes del siguiente:

```bat
cd /d C:\Temp\control-insumos

sqlcmd -S localhost -E -d formularios_db -I -b -i 00_respaldo.sql -o 00_respaldo.log
type 00_respaldo.log

sqlcmd -S localhost -E -d formularios_db -I -b -i 01_validacion_previa.sql -o 01_validacion.log -W -s"|"
type 01_validacion.log

sqlcmd -S localhost -E -d formularios_db -I -b -i 02_crear_tablas.sql -o 02_crear.log
type 02_crear.log

sqlcmd -S localhost -E -d formularios_db -I -b -i 03_verificacion.sql -o 03_verificacion.log -W -s"|"
type 03_verificacion.log
```

Si la instancia tiene nombre, usar `-S localhost\NOMBRE`. Alternativa: SSMS con la base `formularios_db` seleccionada.

Criterios para seguir:
- `00`: "Respaldo verificado: <ruta>". Si no informa carpeta, definir `@carpeta_manual` en el script.
- `01`: ninguna fila ERROR ni YA EXISTE; las listas de "otros objetos ins_" y "restricciones" vacias. **Leer la salida**: este script no falla solo.
- `02`: "estructura ins_ lista".
- `03`: "VERIFICACION APROBADA". La lista de "otros objetos modificados hoy" debe estar vacia.

### Reversion

```bat
sqlcmd -S localhost -E -d formularios_db -I -b -i 04_rollback.sql -o 04_rollback.log
type 04_rollback.log
```

Con tablas vacias no requiere cambios. Si hay datos se niega: respaldar con `00` y recien entonces poner `@forzar = 1`. **No restaurar el `.bak` sobre `formularios_db`** para deshacer este modulo: revertiria tambien los datos de los demas modulos.
