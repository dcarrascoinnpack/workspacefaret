# Trazabilidad Central — Fase 2: tablero (cierre técnico local)

Estado al 2026-12-04: **desarrollada y validada solo en local**, rama `feature/trazabilidad-central-fase2`. **No está publicada.** La configuración de TI está en [INSTRUCCIONES_TI_FASE2.md](INSTRUCCIONES_TI_FASE2.md) y los scripts SQL en [sql/](sql/).

## Qué hace

**Página:** `/modules/trazabilidad/tablero/`, con el mismo permiso que la ficha (`trazabilidad_central`). Se llega desde el menú lateral, las pestañas del módulo y el inicio.

- **Indicadores por empresa, sin sumarse entre sí:**
  - Producido, paletizado, liberado, despachado, facturado, pendiente de las NV y guías sin facturar.
  - Producido y liberado aparecen **No disponible**, porque faltan R6 y D3.
- **INNPACK, stock estimado en planta:** paletizado − despacho neto SAP.
  - Desglosado por confianza alta, media y baja.
  - Los saldos negativos y la conversión por confirmar se muestran aparte; no se descuentan ni se ocultan.
  - Despachado, facturado y pendiente se comparan sobre la misma base que el paletizado: las NV con pallets de la temporada.
- **FARET:** sin stock estimado mientras no exista el producido FPS (R6). Muestra solo cifras comerciales. Las ventas a empresas del grupo van aparte (intercompañía).
- **Filtros:** empresa, planta (del paletizado), período (fecha de la NV), estado de la NV, situación, cliente (código o nombre) y artículo (código o descripción).
- **Detalle por NV:** situación, confianza y explicación simple de la diferencia. Cada NV abre su ficha 360 de la Fase 1. Los chips por situación filtran con un clic. Paginación de 50.
- **Antigüedad de los datos:** se muestra la antigüedad de cada fuente y se avisa si hay NV pendientes de actualizar o una fuente caída.

## Arquitectura (simplificada respecto del diseño v2)

```
Workspace tablero/index.php --GET firmado (mismo HMAC + nonce)--> Formularios.Api api/trazabilidad/tablero
   TrazabilidadTablero: NV guardadas (memoria) + pallets (SPAD, caché 10 min) + Tramo/Conciliar de la Fase 1
TrazabilidadRefresco (BackgroundService) --bandeja / despachos/detalle / ficha+despacho--> apisapfaret --> dbo.tc_nv
```

- **Una tabla en lugar de unas 14:**
  - `dbo.tc_nv` guarda una fila por NV con la última lectura de SAP.
  - Pallets, producción, conciliación y excepciones no se guardan: se calculan al consultar en menos de 0,1 s.
  - No hay tablas de producción ni de calidad, porque R6 y D3 están pendientes.
- **Sin tarea programada ni endpoint de lote:** el refresco corre dentro de la API (D5).
- **El tablero no llama a SAP.** Probado: 5 consultas, 0 llamadas.
- **Refresco incremental:**
  - Cada 15 min hace un listado paginado que se puede retomar si se corta.
  - Relee solo las NV nuevas, cambiadas, con movimiento, sin despacho o abiertas con más de 12 h desde su última lectura.
  - Usa como máximo 40 de las 80 llamadas por minuto; las fichas conservan el resto.
  - No lee de la caché, para no guardar datos viejos.
- **Reutilización:** se usa el mismo backend de la Fase 1 (`Tramo`, `Conciliar` y la lectura de NV). Las categorías y los helpers de PHP quedaron en `modules/trazabilidad/_ui.php`, compartidos por la ficha y el tablero.

## Reglas verificadas

| Regla | Cómo se cumple |
|---|---|
| INNPACK = paletizado − despacho neto | Misma conciliación que la ficha. Tabla de verdad: 51/51 y stock de esas NV = 985.673, igual que el análisis |
| FARET con limitaciones | Producido y stock en null con la nota R6. El rango [producido − despachado, liberado − despachado] queda documentado para cuando haya fuentes |
| Sin doble conteo | Cada pallet se cuenta una vez (35.953.276 = suma de la temporada). Las NV con número repetido se muestran una vez. Las ventas al grupo van aparte. Las dos empresas no se suman |
| Factor pendiente | La NV 4028 queda fuera del stock y se muestra aparte. Nunca se aplica el factor |
| Negativos e inconsistencias | 28 NV con saldo negativo, visibles y sumadas aparte. Las excepciones se ordenan primero |
| Estimado ≠ inventario físico | Rótulo «Estimado» y nota en cada indicador y en «Cómo leer este tablero» |
| Fuente caída ≠ 0 | Con Paletizado caído: pallets, paletizado y stock en null y categoría «Paletizado no disponible». Probado |

## Seguridad

- **Llamada al tablero:** usa el mismo HMAC con nonce de un solo uso, la misma tolerancia de reloj y el mismo rechazo de firmas anteriores al arranque del proceso que la ficha. Límite de 20 consultas por minuto por usuario, compartido con la ficha.
- **Permiso efectivo:** `requireModuleAccess` en PHP.
- **Filtros:**
  - Se validan en PHP y en la API, con listas blancas (empresa, estado, situación) y fechas reales.
  - El texto acepta solo letras, números y `. , - _ / & ( ) # ' +`, hasta 60 caracteres. `<`, `>` y `=` se rechazan.
  - Los filtros se aplican en memoria, sin SQL.
- **SQL:** Dapper parametrizado. El usuario de la API solo puede hacer SELECT, INSERT y UPDATE sobre `tc_nv`; DELETE está denegado y DDL no está permitido (probado). La escritura usa `UPDLOCK` y `HOLDLOCK`, para que dos procesos no choquen.
- **Sin credenciales nuevas en el código:** la cadena SQL va solo en la configuración del servidor.

## Validación (local, aislada)

**Aislamiento:**
- PHP y la API corren con un proxy inexistente para cualquier host no local.
- La base es LocalDB, en una instancia propia `trazabilidadlocal` con compatibilidad 130.
- Fixtures con datos reales anonimizados, fuera de Git.
- Playwright bloquea cualquier host externo.

| Prueba | Resultado |
|---|---|
| Suite Fase 2: reglas, conciliación, filtros, validación, seguridad, sin llamadas a SAP | 42/42 |
| Persistencia y fallas: reinicio (149 NV cargadas desde la base sin SAP), Paletizado caído, SAP caído | 8/8 |
| Regresión Fase 1 (`pruebas.py`: ficha, tabla de verdad, seguridad, límites) | 49/49 sumando corridas: en frío pasan las 48 restantes; la tabla de verdad da 51/51 con las fichas espaciadas. Con las 51 fichas seguidas y la caché vacía, algunas NV salen «SAP no disponible» por el tope de 80/min. El código original de la Fase 1 hace lo mismo (las mismas 36 NV): es el tope funcionando, no una regresión |
| Scripts SQL: crear dos veces, permisos, reversa dos veces | OK |
| Navegador: login real, temas claro y oscuro, 390, 1024 y 1440 px sin desborde, enlace a la ficha, chips, entrada maliciosa descartada sin inyección, 5 módulos sin errores PHP | OK |
| `tests/aplicaciones_test.php` | OK (12 aplicaciones) |
| Consumo SAP medido: 149 NV cargadas desde cero | 434 llamadas en total (refresco más las fichas de las pruebas); máximo 57 en cualquier ventana de 60 s (tope 80); máximo 2 simultáneas (tope 4) |
| Tiempo de respuesta del tablero | 0,02–0,22 s |

## Revisión independiente

Un revisor sin acceso a mis conclusiones encontró 2 hallazgos críticos, 2 importantes y 5 menores. Todos están corregidos, salvo uno que corresponde al diseño:

- **Críticos:**
  - Con Paletizado caído aparecían ceros.
  - Una venta INNPACK al grupo se contaba dos veces.
- **Importantes:**
  - El refresco podía guardar datos de la caché de 5 minutos.
  - El listado no se podía retomar y sus consultas se traslapaban.
- **Menores:**
  - El conteo de pendientes incluía NV con error.
  - Podía haber un choque de clave entre dos procesos.
  - La caché se revisaba recién después del semáforo de concurrencia.
- **Corrección propia, durante la revisión:** los pallets de una NV con número repetido se contaban por cada documento.
- **Se mantiene, según el diseño aprobado:** una regla de conversión PROPUESTA saca la NV del stock y la muestra aparte (NV 4028).

## Pendientes (no bloquean el desarrollo; sí la publicación)

- **Fase 1:** D1 (agregar las rutas `bandeja` y `despachos/detalle`), D2, D3, D9, NTP y R6. Preguntas Q1 y Q4.
- **Fase 2:**
  - D5: configurar el pool de IIS.
  - D6: ejecutar los scripts 01 y 02.
  - D7: crear el login SQL.
- **Contrato de la bandeja por confirmar con apisapfaret:** que `estado=abiertas` respete `hasta`. Si no lo respeta, solo se repiten NV en el listado (más llamadas); las cifras no cambian.
