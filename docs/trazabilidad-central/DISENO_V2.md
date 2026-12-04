# Trazabilidad Central — Fase 0.3: Diseño funcional, arquitectura y plan de implementación (v2)

**Fecha:** 2026-12-04 · **Estado:** propuesta para aprobación. No incluye código de implementación ni nada publicado.
**Evidencia:** `analisis\` (datos normalizados, scripts y JSON) y `mockups\trazabilidad_central_mockup.html`.
**Convención:** cada afirmación está marcada como **[HECHO]** (verificado con datos o código), **[HIPÓTESIS]** (consistente con la evidencia, no confirmada) o **[PREGUNTA]** (requiere confirmación humana).
**v2:** incorpora la revisión crítica independiente (sección 14). Cambian la arquitectura de la Fase 1, las reglas de confianza, el rango FARET, el modelo de datos y las cifras del mockup.

---

## 1. Resumen ejecutivo

Trazabilidad Central es un módulo de Workspace Faret que muestra en una sola ficha el ciclo de una NP, OT o NV, en dos tramos:

- **FARET:** plan → producción → calidad → despacho y factura.
- **INNPACK:** pliego o producto recibido → armado en taller → pallets → despacho y factura al cliente.

Cada cifra indica su fuente y su tipo de dato (**real**, **documental**, **estimado** o **no disponible**), y el módulo señala dónde se produce cada diferencia.

**El stock estimado de producto terminado es un componente**, no el objetivo. Temporada 2026, 51 NV INNPACK de clientes externos con 11.909 pallets:

- **31 NV (58,7 % de los pallets) cuadran** dentro de 2 pallets o 2 %.
- **8 NV (8,0 %)** tienen diferencias menores (hasta 5 %).
- **7 NV (16,4 %)** tienen stock probable en planta, por **≈ 845.000 unidades**.
- **5 NV (17 %)** requieren revisión o una respuesta de Producción o Logística.

La fórmula se validó con una segunda fuente: los pallets declarados en SAP coinciden con los pallets equivalentes en 33 de 36 NV.

**Arquitectura en dos pasos:**
1. **Fase 1, sin sincronización ni base propia:** la ficha 360° consulta al momento SPAD (solo datos de FPS) y apisapfaret, a través de Formularios.Api, con caché corta. No crea tablas ni procesos programados.
2. **Fase 2 en adelante:** un modelo de lectura pequeño y medido (tablas `tc_*`), alimentado por lotes cortos y acotados, para el stock, el dashboard y el historial.

**Todo lo comercial de SAP viene solo de apisapfaret**, incluidos los campos que SPAD también entrega desde su copia de SAP: esos se descartan.

**Dictamen:** **APTO para iniciar la Fase 1** una vez aprobado este diseño y con las decisiones D1 (consumidor apisapfaret) y D2 (token SPAD) para conectarla a datos reales. Mientras tanto se desarrolla con datos de prueba reales. Las fases 2 a 4 tienen condiciones propias (sección 8).

---

## 2. Cierre de brechas

| # | Brecha | Resultado | Estado |
|---|---|---|---|
| B1 | ¿apisapfaret entrega existencias de producto terminado por bodega, lote, artículo o NV? | **Parcial.** `articulos/{item}/stock` (por almacén). `almacenes/{cod}/stock?item=` (lote y cantidad; tope de 300 sin `item`). `lotes/{lote}/trazabilidad` (NV del lote, Atributo1). `inventario/antiguedad` (almacén + lote + `MnfSerial`; filtra solo por grupo). **Ninguna ruta entrega "Bodega X + ítem Y por lote con su NV" en una sola consulta**, y no existe un atributo NP/OT. | [HECHO] Requisito futuro R1; no bloquea |
| B2 | ¿Basta el endpoint de Paletizado de SPAD (`kpi/paletizado`)? | **Basta para el nivel NV, con brechas:** (a) `sku` = `palets.itemcode_sap` (2,96 % de error en 2026); el ítem de la etiqueta no está disponible; (b) no expone pallets eliminados; (c) solo filtra por fecha (tope 20.000 filas / 400 días, caché de 60 s; aviso `truncado`). Mitigación: conciliar por NV, ventanas que nunca lleguen al tope (si `truncado`, la lectura se descarta) y detectar eliminaciones solo dentro de ventanas comparables. | [HECHO] Mejora R2 (opcional) |
| B3 | Producto terminado FARET vendido a INNPACK | FARET vende pliego y también **estuches terminados con el mismo ItemCode**, que INNPACK revende. FARET 22986 → INNPACK 4093 y FARET 23257 → INNPACK 4167: mismas cantidades, factura INNPACK un día después. La relación se apoya en `U_RefOrdenVenta` y en FPS (`NotaVentaInnpack`), **no en un vínculo documental línea a línea**: el emparejamiento por ítem es una inferencia, rotulada como tal. | [HECHO] los documentos; [PREGUNTA] traslado físico (Q4) |
| B4 | ¿Otra fuente de producto terminado embalado en FARET? | **QCS** registra por certificado: bultos, unidades por bulto, tipo de embalaje y bodega de destino. Es un agregado por NP, sin ID ni ubicación. `registro_pt_pallets` = pallets inspeccionados (una muestra). LogisticControlCenter no registra producto terminado. Paletizado **admite** la planta Faret pero no se usa. **No existe un inventario de producto terminado FARET por pallet.** | [HECHO] |
| B5 | TAPA + BASE y Trumao | Solo la NV 4028 (Trumao, ítem de juego "TP. + BS."): 277 pallets TAPA + BASE y 75 TAPA = 352 escaneos × 2.200 = 774.400; SAP despacha 389.400 juegos; las facturas declaran 354 pallets; apisapfaret aplica un **factor 0,5** a los pallets de Trumao, "PENDIENTE DE ANÁLISIS". Lo consistente: escaneos × 2.200 × 0,5 = juegos (−0,6 %). **No es una regla:** la cifra principal se muestra sin factor; la versión con factor se muestra aparte como PROPUESTA. | [HIPÓTESIS]; [PREGUNTA] Q1 |
| B6 | Escala de FPS | En FARET, FPS registra algunos ítems **en miles**: NP 22589 tiene 8 de 14 ítems con producido 40 frente a 40.000 liberados y despachados. Es una inconsistencia de unidad, no una doble liberación. La doble liberación real es otro caso (ítem 4093653714862: 44.000 liberados frente a 22.000 despachados). | [HECHO]; [PREGUNTA] Q8 |
| B7 | Preguntas que solo pueden responder personas | Sección 11. Q1, Q2 y Q4 condicionan cifras de stock. | — |

---

## 3. Matriz de fuentes

| Indicador | FARET (tramo 1) | INNPACK (tramo 2) | Tipo | Fuente oficial (vía) |
|---|---|---|---|---|
| Solicitado | NV FARET por línea (**vigente**: se descuenta lo cerrado sin despachar) | NV INNPACK por línea (ídem) | Documental | SAP (apisapfaret `ventas/notaventa/{n}`) |
| Plan de fabricación | Bloque 90 de la OT | Bloque 90 (TALLER) | Documental | FPS (SPAD `kpi/trazabilidad-np`, **solo los campos de FPS**) |
| Producido real | Sesiones FPS (con alerta de escala) | **No disponible:** los talleres no registran en FPS → se usa lo paletizado | Real / No disponible | FPS (SPAD) |
| Etapa productiva | Ruta, estatus y máquina | Ruta + último pallet | Real | SPAD `orden-fabricacion`, `ordenes-estado` |
| Paletizado | **No disponible** (bultos QCS como referencia, Fase 2) | Pallets × cantidad | Real | Paletizado (SPAD `kpi/paletizado`) |
| Liberado por Calidad | `CantLiberCcBPT` | ídem | Documental (contraste) | QCS — **no disponible hasta la decisión D3** |
| Registrado en SAP para despacho | Pendiente de NV abierta; facturas de reserva | ídem | Documental | apisapfaret |
| Despachado | Despacho neto por línea | ídem + pallets declarados | Documental | apisapfaret `notaventa/{id}/despacho`, `despachos/detalle` |
| Facturado | Facturas directas + facturas de guía (las guías sin facturar se muestran aparte) | ídem | Documental | apisapfaret |
| En planta | **Rango** entre dos estimaciones (6.2) | Paletizado − despachado | Estimado | Cálculo propio |
| Preparado / carga física | No disponible | No disponible | No disponible | Ningún sistema |
| Stock SAP por bodega y lote | Contraste (Fase 2) | Contraste (Fase 2) | Documental | apisapfaret (B1) |

**Prohibido como fuente, aunque esté disponible en un endpoint reutilizado:**
- En SPAD: los bloques `cab.cliente`, `com` (solicitado/despachado) y `stock` de `trazabilidad-np`, y además `traslado-pliegos`, `liberaciones-np` y todo `kpi/comercial/*`. Vienen de la copia nocturna de SAP que SPAD carga por linked server.
- En fps-api: `trazabilidad/np`, `liberaciones*` y `despachos` (linked server).
- En QCS: `CantDespa`.

El cliente de Trazabilidad Central se lee de un **lector con lista blanca de campos** y la prueba de contrato (8, Fase 1) falla si se usa un campo prohibido.

---

## 4. Arquitectura

### 4.1 Fase 1: consulta al momento (sin base propia ni sincronización)

```mermaid
flowchart LR
  U((Usuario)) --> WS["Workspace .70<br/>modules/trazabilidad (PHP servidor)<br/>api.php → HMAC propio"]
  WS --> FA["Formularios.Api .161<br/>api/trazabilidad/* (GET)<br/>caché en memoria 5-10 min"]
  FA -->|token acotado GET, IP .161<br/>solo campos FPS| SPAD["SPAD API .161 → FPS .230"]
  FA -->|consumidor 'trazabilidad'| APIS["apisapfaret .161 → Service Layer"]
```

- **La ficha se arma por demanda:**
  - Búsqueda por número: NP/OT → SPAD; NV FARET/INNPACK → apisapfaret.
  - Ficha de una NV: 2–4 llamadas a apisapfaret (NV, despacho, flujo) + 1–2 a SPAD (`trazabilidad-np` de **1 NP**, `orden-fabricacion`) + pallets de la NV (`kpi/paletizado` en ventanas desde la fecha de la NV, filtrado en el servidor).
- **Caché** en memoria de Formularios.Api, con clave por consulta: 5 min para las fichas y 10 min para los pallets por ventana. Un botón "Actualizar" ignora la caché con un mínimo de 60 s entre recargas por NV.
- **Carga:** proporcional al uso (decenas de fichas por día). Sin procesos programados ni tablas nuevas. **No toca formularios_db** (que está en SAP_NEW .230).
- **Límites:** la búsqueda por cliente o artículo y el dashboard **no** existen en la Fase 1, porque requieren un índice (Fase 2).
- **Fallas:** cada bloque de la ficha se arma por separado. Si cae SPAD, se ven los documentos SAP y viceversa, con el aviso "Fuente no disponible" (patrón de la comparación FPS de Desgaje).

### 4.2 Fase 2 en adelante: modelo de lectura pequeño

```mermaid
flowchart LR
  T["Tarea programada .161<br/>cada 15 min"] -->|"POST firmado (HMAC + nonce)<br/>procesa UN lote ≤ 45 s"| FA["Formularios.Api<br/>TrazabilidadLote<br/>sp_getapplock · marcas de agua"]
  FA --> SPAD & APIS
  FA --> DB[("formularios_db (.230)<br/>tablas tc_* — solo cambios")]
  WS["Workspace"] --> FA
```

- **Sin proyecto nuevo ni reestructuración del repo:** Formularios.Api no tiene `.sln` y un proyecto de consola rompería la compilación. La tarea programada invoca un endpoint interno que procesa **un lote acotado** y termina en menos de 45 s (por ejemplo, 10 NV o una ventana de pallets). La siguiente invocación continúa desde la marca de agua. Un reciclaje del pool de IIS solo interrumpe un lote, y el lote es idempotente. Alternativa equivalente, a decidir en D5: un `BackgroundService` con el mismo lote y el mismo lock.
- **Volumen estimado en formularios_db:**
  - Pallets: unos 15.000 por temporada.
  - Líneas de NV y de despacho: unos 5.000 por año.
  - Conciliación: una fila por NV activa y por día, unas 70.000 por año.
  - En total **menos de 100 MB por año**.
  - Se escriben **solo filas nuevas o cambiadas** (upsert con hash). TI debe aprobarlo y medirlo en .230 (D6).
- **"Activa"** = NV o NP con un pallet, una sesión FPS o un documento SAP en los últimos 120 días. **Una NV abierta sin movimiento no es activa.** Así se excluyen, por ejemplo, las NV FARET vencidas sin actividad. Las NV abiertas sin movimiento se revisan una vez por semana.

### 4.3 Frecuencia y carga (Fase 2)

| Fuente | Lectura | Frecuencia | Carga | Notas |
|---|---|---|---|---|
| Paletizado (SPAD) | Ventanas de 7 días desde la última marca de agua; carga inicial desde 2026-07-01 en ventanas semanales | 15 min (07–23 h) | 1 llamada por lote | Si la respuesta trae `truncado`, se descarta y se reduce la ventana |
| FPS (SPAD) | `trazabilidad-np` en **lotes de 20 NP** activas (SPAD advierte que 200 NP es una carga excesiva; el endpoint no tiene caché) | 60 min, repartido en lotes | ≤ 8 llamadas por hora | **Antes de la Fase 2 se mide el tiempo y la carga en .230 en una ventana acordada con TI** |
| SAP (apisapfaret) | `despachos/detalle` por **semana** y empresa (tope de 3.000 líneas; si trae `truncado`, se parte la ventana) | 30 min | 2–4 llamadas | No trae NC ni devoluciones: esas se cubren con la relectura nocturna |
| SAP (apisapfaret) | NV + despacho de las NV con documentos nuevos | 30 min | 0–40 llamadas, ≤ 30 por minuto, en secuencia | — |
| SAP (apisapfaret) | Relectura de las NV activas | Noche 00:30–02:30 | Hoy unas 200 NV × 2 = 400 llamadas ≈ 14 min | Tope configurable; se mide antes de fijarlo |
| QCS | Según D3 | Diaria | 1 consulta | Solo si D3 se aprueba |

### 4.4 Sincronización incremental y eliminaciones

- **Pallets:** upsert por `palets.id` (PK de origen) y registro de la ventana en que se vio. **Un pallet que sale de la ventana por fecha no es un pallet eliminado.** Una eliminación solo se infiere cuando un `id` desaparece al releer **la misma ventana**: se marca `eliminado_detectado_en`, se excluye del cálculo y genera una excepción. Las eliminaciones antiguas (fuera de las ventanas que se releen) no se detectan; para eso está R2.
- **SAP:** `despachos/detalle` dispara la relectura de su NV. Las cancelaciones, NC y cierres manuales se recogen en la relectura nocturna. Los documentos que ya no aparecen se marcan `vigente = 0`, no se borran.
- **Idempotencia:** clave natural más hash de contenido. Repetir un lote no duplica nada.

### 4.5 Fuentes no disponibles

- `tc_fuente_estado` registra: última vez correcta, último error, filas y duración.
- La interfaz muestra "Datos de X al dd-mm hh:mm". Si el atraso supera el umbral (Paletizado o SAP 2 h, FPS 4 h, QCS 36 h), aparece un banner y la confianza baja un nivel.
- Disyuntor por fuente: tras 3 errores seguidos, esa fuente se salta hasta la ventana siguiente.

### 4.6 Seguridad

- **Módulo `trazabilidad_central`:** `ver` (consulta) y `gestionar` (estado y comentarios de excepciones). Solo `admin_ti` lo ve al publicarse.
- **Reglas de conversión:** **solo admin_ti puede activarlas, con la aprobación registrada de un responsable de Producción** (nombre, fecha y evidencia). Separación de funciones: quien propone no confirma.
- **Workspace → Formularios.Api:** `api.php` (lista blanca, sesión, nivel, mismo origen) con una **clave HMAC propia del módulo** y un **nonce**. No se reutiliza la clave de Extintores ni la de Insumos.
- **Formularios.Api → fuentes:**
  - Consumidor apisapfaret propio, en Enforce, con lista blanca de rutas.
  - Scopes por fase: Fase 1 `ventas:read` + `logistica:read`; `inventario:read` recién en la Fase 2.
  - Token SPAD acotado a la IP .161 y a las rutas de la sección 4.7.
- **Usuarios SQL separados (Fase 2):** el lote escribe solo en `tc_*` y la API web solo lee `tc_*`.
- **Sin escrituras en los sistemas de origen.** Credenciales solo en la configuración de los servidores, fuera de Git.

### 4.7 Reutilización

| Se reutiliza | Para qué | Restricción |
|---|---|---|
| SPAD `kpi/trazabilidad-np` | Plan bloque 90, producido por SKU, pliego, piezas por pliego | Lista blanca: solo bloques FPS (`b90`, producido, pxp); 1–20 NP por llamada |
| SPAD `orden-fabricacion`, `ordenes-estado`, `kpi/np-terminadas` | Etapa, ruta, máquina, estado | Ídem (descartar campos de origen comercial) |
| SPAD `kpi/paletizado` | Pallets | Ventanas sin truncamiento |
| apisapfaret `ventas/notaventa/{n}`, `documentos/notaventa/{id}/despacho`, `documentos/{tipo}/{id}/flujo`, `despachos/detalle` | NV, despacho neto, cadena documental, pallets declarados | Consumidor propio |
| Regla de despacho neto (apisapfaret) | No se recalcula | — |
| Puente SKU FARET↔INNPACK (SPAD: código entre paréntesis) | Relación de ítems intercompañía | Se replica como regla documentada (es una inferencia) |
| Workspace: login, permisos, layout ERP, `api.php` + `_firma.php`, `config/aplicaciones.php` | Interfaz y seguridad | Nueva clave HMAC |

---

## 5. Modelo de datos (Fase 2; formularios_db, tablas `tc_*`)

| Tabla | Clave | Contenido |
|---|---|---|
| `tc_np` | np | OT, estado, fecha de entrega (FPS) |
| `tc_np_nv` | np, empresa, **nv_docentry** | Relación n:m (OT 21645 → 2 NV; NV 4070 y 4128 → 2 OT), origen (FPS / Paletizado / U_RefOrdenVenta) y nivel (documental o inferido) |
| `tc_nv` | empresa, docentry | docnum, cliente, tipo de cliente (EXTERNO/GRUPO), estado, `vigente`, NV de la otra empresa + origen del vínculo (U_RefOrdenVenta / FPS / inferido) |
| `tc_nv_linea` | empresa, docentry, linenum | ítem, UM, cantidad, pendiente, cerrada, almacén; **solicitado vigente** |
| `tc_nv_despacho_linea` | empresa, docentry, linenum | guías, fact. directa, fact. de guía, fact. reserva, devuelto, NC, reingreso, despachado neto, guías sin facturar |
| `tc_doc_despacho` | empresa, tipo, docentry, linenum | fecha, NV, ítem, unidades, pallets (UDF clasificado), entre empresas, `vigente` |
| `tc_produccion` | np, id_proceso, itemcode | plan, producido, sesiones, estatus, **marca de escala** |
| `tc_pallet` | id (PK origen) | id_palet, np, nv, planta, tipo, taller (normalizado), ítem, cantidad, fecha, ventana en que se vio, eliminado detectado |
| `tc_calidad` | **empresa, clave_qcs, numitem, itemcode** | `clave_qcs` = NP para FARET y **NV para INNPACK** (semántica de QCS); liberado, saldo, cuarentena, bultos |
| `tc_regla_conversion` | id | ítem exacto + cliente (no un patrón de texto), factor, estado (PROPUESTA/CONFIRMADA/RETIRADA), evidencia, propuesto por, confirmado por, vigencia |
| `tc_conciliacion` | corrida, empresa, nv_docentry, **itemcode ('*' = total NV)**, tramo | unidades sin factor, unidades con factor (si hay regla), despachado, saldo, pallets eq., categoría, confianza, motivo, versión de reglas |
| `tc_excepcion` | id; **único (tipo, clave)** | detalle, severidad, primera y última vez, estado actual, responsable sugerido |
| `tc_excepcion_hist` | id | cambio de estado o comentario, usuario, fecha |
| `tc_corrida`, `tc_fuente_estado` | — | Bitácora y salud |

**Reglas de clave:**
- La clave comercial siempre es (empresa, DocEntry).
- Se suman las líneas de una NV que tienen el mismo ítem.
- La conciliación se hace por NV, nunca por ítem global (el ítem 4498012500297 está en las NV 3957 y 4103).
- Un pallet sin NV toma la NV de FPS (confianza media).

---

## 6. Reglas de cálculo (versión 1)

### 6.1 INNPACK (producto terminado paletizado)

1. **Universo:** pallets con `fecha_registro` ≥ 2026-07-01 (corte propuesto, Q6) y NV de **clientes externos**. La NV 3921, de cliente del grupo, queda fuera.
2. **Unidades:** `cantidad` **sin factor**. Si existe una regla de conversión, se calcula además la versión con factor, que solo se vuelve principal cuando la regla está CONFIRMADA.
3. **Despachado:** despacho neto de apisapfaret de las líneas de la NV (total de la NV como indicador principal; el detalle por ítem es "indicativo" mientras no exista R2).
4. **Saldo** = unidades − despachado. **Pallets eq.** = saldo ÷ (unidades ÷ pallets de la NV).
5. **Categoría,** evaluada en este orden; gana la primera que se cumple:

| Orden | Categoría | Condición | Confianza | Excepción |
|---|---|---|---|---|
| 1 | FACTOR_PENDIENTE | La NV tiene una regla de conversión en PROPUESTA | Baja | Sí (pregunta) |
| 2 | SIN_DESPACHO | Despachado = 0 | Alta (pallets reales) | No |
| 3 | CUADRA | \|pallets eq.\| ≤ 2 **o** \|saldo\| ≤ 2 % | Alta | No |
| 4 | STOCK_PROBABLE | Saldo > 0, NV abierta y pendiente ≥ saldo | Media | No |
| 5 | DIF_MENOR | \|saldo\| ≤ 5 % y \|pallets eq.\| ≤ 20 | Media | Informativa |
| 6 | SALDO_MAYOR_QUE_PENDIENTE | Saldo > 0, NV abierta, pendiente < saldo | Baja | Sí |
| 7 | CERRADA_CON_SALDO | Saldo > 0 y NV cerrada | Baja | Sí |
| 8 | SOBRE_DESPACHO | Saldo < 0 fuera de tolerancia | Baja | Sí |

Ajustes a la categoría:
- Si alguna fuente está atrasada, la confianza baja un nivel.
- Si los pallets declarados en SAP difieren de los equivalentes en más de 5 % (solo documentos de una única NV), se genera una excepción de control cruzado.

**Resultado con datos reales (temporada 2026, 51 NV, 11.909 pallets):**

| Categoría | NV | Pallets |
|---|---|---|
| CUADRA | 31 | 58,7 % |
| DIF_MENOR | 8 | 8,0 % |
| STOCK_PROBABLE | 6 | 16,2 % |
| SIN_DESPACHO | 1 | 0,2 % |
| FACTOR_PENDIENTE (4028) | 1 | 3,0 % |
| SALDO_MAYOR_QUE_PENDIENTE (4029) | 1 | 2,3 % |
| CERRADA_CON_SALDO (4015) | 1 | 3,9 % |
| SOBRE_DESPACHO (3996, 4013) | 2 | 7,8 % |

**Stock en planta:**
- Se muestra **siempre la suma de todos los saldos positivos** (985.673 unidades, sin la NV 4028).
- Desglose: 845.286 en NV con stock probable o sin despacho, y el resto en NV que cuadran o tienen diferencias menores.
- No se ocultan saldos dentro de la tolerancia.

**Prueba de aceptación:** la tabla de verdad de las 51 NV queda como caso de prueba del motor.

### 6.2 FARET (sin pallets)

1. **Producido:** FPS. Si un ítem tiene producido ≈ liberado ÷ 1.000 (o despachado ÷ 1.000), se marca **"escala FPS"**, no se usa el producido y se genera una excepción. No se corrige automáticamente (Q8).
2. **Liberado:** QCS (cuando lo permita D3).
3. **Despachado:** despacho neto de apisapfaret. **Incluye la venta a INNPACK**, que cierra el tramo FARET.
4. **En planta = rango [mín(A, B), máx(A, B)]**, con A = producido − despachado y B = liberado − despachado. Los valores negativos se muestran como excepción y no se truncan. Sin QCS, solo se muestra A, rotulado "incluye merma no identificada".
5. **Confianza máxima: Media.** En la muestra, la mediana de lo producido y nunca despachado en NV cerradas es de **6 a 7 %**: merma o producción en exceso.
6. Excepciones distintas:
   - "Escala FPS".
   - "Liberación mayor que despacho en NV cerrada" (posible doble liberación).
   - "Liberación mayor que producción" (más de 10 %).

### 6.3 Intercompañía

- **Pliego:** otro artículo. Es un tramo con cantidades propias (despacho FARET a INNPACK, recepción INNPACK). No se cruza con los pallets.
- **Estuche terminado con el mismo ItemCode:** el tramo FARET termina en la venta a INNPACK; el tramo INNPACK = despacho FARET→INNPACK − despacho de INNPACK al cliente. El vínculo entre las NV es **inferido** y se rotula así. La salida al cliente final se cuenta una sola vez (desde la NV INNPACK). Q4 define si ese saldo es físico o solo documental.
- Las NV de clientes del grupo (C763942503, C965086609, C995904306) nunca cuentan como salida al cliente.

---

## 7. Diseño funcional y experiencia de usuario

El mockup está en `mockups\trazabilidad_central_mockup.html` y usa las cifras de la v2. Ábrelo con un servidor local o arrastrándolo al navegador. Arranca en tema oscuro, igual que Workspace, y tiene un selector de tema.

| Pantalla | Fase | Contenido |
|---|---|---|
| **Buscador** | 1 (número de NP/OT/NV) · 2 (cliente o artículo) | Reconoce el tipo de número; si es ambiguo, pide la empresa |
| **Ficha 360°** | 1 (sin stock) · 2 (con stock y confianza) | Encabezado (empresa, artículo, cliente, confianza). Flujo por tramo: una tarjeta por etapa con cantidad y tipo de dato, **horizontal en escritorio y vertical en móvil**. Pestañas: Resumen · Producción · Pallets · Calidad · Documentos SAP · Cálculo |
| **Resumen ejecutivo** | 2 | KPIs por categoría, "dónde está el producto", atención, frescura de fuentes |
| **Stock estimado** | 2 | INNPACK / FARET (rango) / intercompañía; exportar |
| **Diferencias** | 3 | Qué pasa, fuente probable, responsable, estado e historial |

**Principios:**
- Cuatro estilos de dato (Real, Documental, Estimado, No disponible) que no dependen de los colores de negocio.
- La fuente de cada cifra se ve **al tocarla o al pasar el cursor** (accesible desde el teclado).
- Lenguaje de planta. Las cifras con factor PROPUESTO nunca son la cifra principal.
- Si una etapa no es decreciente (por ejemplo, liberado > paletizado), se muestra una marca "ver por qué".
- Navegación con elementos `button` y `a href`, foco visible y menú plegable en móvil, según `sidebar.js` de Workspace.

---

## 8. Plan por fases

### Fase 1 — Buscador por número y ficha 360° (consulta al momento)

| Aspecto | Detalle |
|---|---|
| Repositorios | Formularios.Api (vertical `Trazabilidad`: controlador GET, servicio, clientes de SPAD y apisapfaret con lista blanca, caché en memoria); workspacefaret (`modules/trazabilidad/`, `api.php`, `config/modulos.php`, `config/aplicaciones.php`, sidebar) |
| Base de datos | **Ninguna tabla nueva** |
| Dependencias | D1 (consumidor apisapfaret, solo configuración), D2 (token SPAD, solo configuración), D9 (clave HMAC del módulo). **Hasta tenerlas, se desarrolla y prueba con fixtures reales de `analisis\`** |
| Pruebas | (1) Unitarias con fixtures: los 18 casos de la Fase 0.1 y los de la v2 (facturado 3957 = 2.434.776; guías sin facturar 221.100). (2) **Prueba de contrato SPAD:** falla si cambia la forma o si se lee un campo prohibido. (3) Prueba de caída de cada fuente (bloques independientes). (4) Medición del tiempo de la ficha con datos reales: objetivo < 3 s sin caché |
| Aceptación | Cifras iguales a las del análisis en los casos de prueba; ninguna llamada del navegador a APIs de origen; ningún campo comercial tomado de SPAD; ninguna escritura |
| Reversa | Restaurar los archivos web desde el respaldo (script de despliegue estándar) y la DLL de la API. No hay datos que limpiar |

### Fase 2 — Índice, stock estimado y dashboard

| Aspecto | Detalle |
|---|---|
| Cambios | Tablas `tc_*` (script ejecutado por TI); endpoint de lote + tarea programada (o `BackgroundService`, según D5); motor de reglas 6.1–6.3 versionado; búsqueda por cliente y artículo; dashboard; pantalla de stock; pestaña Cálculo |
| Requisitos previos | D5, D6 (aprobación y medición en .230), D7 (usuarios SQL separados); medición de SPAD en .230; Q1, Q2 y Q4 (si no llegan, las reglas quedan en PROPUESTA y la interfaz lo muestra) |
| Pruebas | Tabla de verdad de las 51 NV; idempotencia (repetir un lote no cambia nada); ventana truncada (se descarta); eliminación dentro de la misma ventana frente a salida por fecha; intercompañía (22986→4093, 23257→4167); **conteo físico de muestra** de 3 a 5 NV junto a Logística |
| Aceptación | Las NV en CUADRA con confianza alta tienen ≤ 2 pallets de diferencia frente al conteo físico; cada saldo se puede rastrear a su fórmula, sus datos de entrada y su versión |
| Reversa | Desactivar la tarea programada; flag que apaga el stock (la Fase 1 sigue); las tablas `tc_*` se respaldan y luego se eliminan con un script de TI. No afecta a ningún otro sistema |

### Fase 3 — Excepciones y alertas

- **Cambios:**
  - Reglas de excepción (6.1, 6.2, control cruzado de pallets, eliminaciones, fuentes atrasadas, escala FPS).
  - Estado y comentarios con historial (nivel `gestionar`).
  - KPIs en "Requiere tu atención".
  - Correo opcional, reutilizando el servicio de correo existente.
- **Aceptación:** los casos conocidos (3996, 4013, 4015, 4029, 4028, NP 22589 en escala y doble liberación) se detectan y quedan explicados; no hay correcciones automáticas en los sistemas de origen.
- **Reversa:** desactivar las reglas o notificaciones por configuración.

### Fase 4 — Validación operacional y publicación controlada

- Piloto de 2 semanas con usuarios designados.
- Comparación diaria con QCC Despachos y SPAD, documentando por qué difieren: fórmulas distintas, y SPAD tiene un día de desfase.
- Ajuste de umbrales.
- Validación firmada por los responsables de área.
- Despliegue con los scripts y respaldos estándar, siempre con aprobación explícita.
- Actualizar `config/novedades_version.php`.

### Qué se puede hacer sin esperar a Producción y Logística

- Toda la Fase 1.
- El motor de reglas con FACTOR_PENDIENTE.
- La interfaz completa con fixtures reales.
- Las excepciones que no dependen de factores.

---

## 9. Requisitos futuros a otros sistemas (no bloquean)

| Id | Sistema | Requisito |
|---|---|---|
| R1 | apisapfaret | Stock por almacén + artículo con lote y atributos (NV, FolioCC); stock por almacén sin ubicaciones (OBTQ) |
| R2 | SPAD | `kpi/paletizado`: ítem de la etiqueta del mismo correlativo, filtro por NP/NV o `id > X`, eliminaciones (`panel_auditoria`) |
| R3 | apisapfaret | Despacho de varias NV en una sola llamada |
| R4 | apisapfaret | Revisar el factor 0,5 de Trumao según Q1 |
| R5 | FPS / Producción | Unidad de medida del producido en los ítems con escala en miles (Q8) |

## 10. Decisiones pendientes de TI

| Id | Decisión | Recomendación | Fase |
|---|---|---|---|
| D1 | Consumidor apisapfaret "trazabilidad" | Enforce, lista blanca de rutas, `ventas:read` + `logistica:read` (FARET e INNPACK); `inventario:read` en la Fase 2 | 1 |
| D2 | Token acotado de SPAD | Rutas `kpi/trazabilidad-np`, `orden-fabricacion`, `ordenes-estado`, `kpi/np-terminadas`, `kpi/paletizado`; GET; IP .161; 180 días | 1 |
| D3 | Lectura de QCS | Primero verificar si `apiqualitycontrolfaret` u otra API de QCS existente expone las liberaciones por NP + ítem. Si no, un login de solo lectura propio (carga mínima diaria en .231). **No:** fps-api `liberaciones*` ni SPAD `liberaciones-np` | 2 |
| D4 | Fuente de Paletizado | SPAD `kpi/paletizado` ahora; R2 o una cuenta MySQL de solo lectura remota después | 2 |
| D5 | Ejecución de lotes | Tarea programada → endpoint de lote (recomendado) o `BackgroundService` | 2 |
| D6 | Tablas `tc_*` en formularios_db (SAP_NEW .230) | Aprobar con el volumen estimado (< 100 MB/año, solo cambios); medir; respaldo incluido | 2 |
| D7 | Usuarios SQL | Uno de escritura (lote) y uno de lectura (API), ambos limitados a `tc_*` | 2 |
| D8 | Retención | Snapshots de 13 meses; conciliación diaria | 2 |
| D9 | Clave HMAC del módulo + nonce | Clave nueva y exclusiva | 1 |
| D10 | Deudas de seguridad detectadas | Cuenta de API de SPAD con db_owner; `sa` en código de Paletizado; endpoints de Paletizado sin autenticación; claves en `appsettings.json` de apisapfaret (revisar la rotación: se mostraron durante esta investigación); cuota de apisapfaret compartida por Workspace | — |

## 11. Preguntas para Producción y Logística

| Id | Para | Pregunta | Ejemplo real | Qué cambia |
|---|---|---|---|---|
| **Q1** | Producción | En la NV 4028 (Trumao, TP. + BS.) hubo 277 escaneos "TAPA + BASE" y 75 "TAPA", cada uno de 2.200. ¿Cada escaneo es medio pallet físico (tapas o bases) o un pallet completo de 2.200 juegos? | 352 escaneos, 354 pallets declarados en SAP, 389.400 juegos despachados | Factor × 0,5 y factor de pallets en apisapfaret |
| **Q2** | Producción / Logística | ¿Se despachan pallets sin escanear? ¿Qué pasa con las etiquetas que no se escanean (16 % en 2026)? | NV 3996: 103.900 despachados de más (≈ 38 pallets) | Interpretación de SOBRE_DESPACHO |
| Q3 | Logística | Cuando una NV se cierra con sobrante, ¿qué pasa con esos pallets? | NV 4015: +63.000 (≈ 21 pallets) | "Stock sin NV" |
| **Q4** | Logística | Los estuches FARET vendidos a INNPACK, ¿se trasladan físicamente o salen directo al cliente? | FARET 22986 facturó el 27-10 e INNPACK 4093 el 28-10 | Planta donde queda el saldo |
| Q5 | Calidad | ¿Los bultos y unidades por bulto de QCS son confiables en FARET? | `CajaCant` / `CajaEstuc` | Etapa "embalado" FARET |
| Q6 | Producción / Logística | ¿Queda stock de la temporada 2025? ¿Se acepta el corte 2026-07-01? | NV 3376: 518.400 sin despacho | Corte |
| Q7 | Producción | ¿Por qué se paletizó más de lo pedido en la NV 4057 (…713030)? | 192.648 frente a 175.000 | Ítem cruzado |
| Q8 | Producción | ¿Por qué algunos ítems FARET tienen el producido FPS en miles? | NP 22589: 40 frente a 40.000 | Regla de escala |
| Q9 | Producción | ¿Sigue en uso "Innpack DA"? | En 2026 todo se registra en SFM | Filtros |

## 12. Riesgos y limitaciones

- **El cálculo es documental:** no identifica qué pallet salió ni ve los pallets despachados sin escanear. Se mitiga con el control cruzado de pallets SAP y con conteos físicos de muestra.
- **FARET sin inventario de producto terminado:** su stock siempre será un rango.
- **SPAD:**
  - Cambia con frecuencia: se mitiga con la prueba de contrato y la lista blanca de campos.
  - `trazabilidad-np` no tiene caché y consulta FPS en vivo: lotes pequeños y medición previa.
  - Si cae, el módulo sigue con el último dato (Fase 2) o muestra la fuente no disponible (Fase 1).
- **Carga en SAP_NEW (.230):** el modelo de lectura vive en el mismo servidor que el ERP. Volumen chico, solo cambios, aprobación y medición de TI.
- **QCS:** tiene doble liberación, filas duplicadas y escala FPS. Es solo contraste y queda fuera de la Fase 1.
- **Tolerancias:** ±2 pallets / 2 % / 5 % son propuestas y se calibran en el piloto.
- **Adopción:** las cifras estimadas siempre llevan su rótulo y su confianza.

## 13. Dictamen técnico

**APTO para iniciar el desarrollo de la Fase 1** con estas condiciones:

1. Aprobación de este diseño v2.
2. Desarrollo con fixtures reales hasta contar con D1, D2 y D9 (solo configuración, a cargo de TI).
3. Cada paso con su plan detallado (archivos, riesgo y prueba) para aprobarlo uno a uno, según las reglas de trabajo seguro.

**La Fase 2 requiere** D5, D6 y D7 y la medición de carga en .230. Las cifras con factor esperan Q1.

El diseño cumple el objetivo original: relaciona plan, producción, etapa, pallets, calidad, despacho y factura por NP, separando FARET e INNPACK, con un stock estimado explicable y auditable. No crea procesos operativos nuevos ni escribe en ningún sistema de origen.

---

## 14. Revisión crítica independiente (resumen y resolución)

| Hallazgo | Severidad | Resolución en la v2 |
|---|---|---|
| `trazabilidad-np`, `traslado-pliegos` y `liberaciones-np` de SPAD traen datos SAP de su copia por linked server | Crítico | Lista blanca de campos FPS; esas rutas quedan fuera (3, 4.7, D2, D3) |
| formularios_db está en SAP_NEW (.230) | Crítico | Fase 1 sin tablas; Fase 2 con solo cambios, volumen estimado y aprobación de TI (4.2, D6) |
| Un proyecto de consola no cabe en Formularios.Api (sin `.sln`) | Crítico | Endpoint de lote + tarea programada, o BackgroundService (4.2, D5) |
| El mockup mostraba el factor × 0,5 como dato | Crítico | La cifra principal va sin factor; FACTOR_PENDIENTE (6.1) |
| Rango FARET invertido (22709) y escala FPS (22589) | Crítico | Rango [mín, máx]; regla de escala (6.2, B6) |
| Facturado 3957 mal calculado; solicitado no vigente; % de 3996 | Importante | Facturado 2.434.776 + guías sin facturar 221.100; solicitado vigente; categorías nuevas |
| Reglas de confianza no excluyentes; ±5 % demasiado amplio | Importante | Orden de evaluación + tolerancia en pallets (6.1) |
| "Auto-corregido" no es posible sin R2 | Importante | Eliminado; el detalle por ítem queda como indicativo |
| Claves del modelo (DocEntry, NULL en PK, QCS NP/NV, excepciones únicas, cancelados) | Importante | Corregido (5) |
| Carga subestimada (NV abiertas sin actividad, `truncado`, NC) | Importante | Definición de "activa", ventanas semanales, relectura nocturna (4.3) |
| Ventana de 120 días frente a corte y eliminaciones | Importante | Carga inicial desde el corte; eliminación solo dentro de la misma ventana (4.4) |
| Permisos para confirmar factores, scopes, HMAC y usuarios SQL | Importante | Separación de funciones, scopes por fase, clave propia, usuarios separados (4.6) |
| QCS: credencial nueva en .231 | Importante | Fuera de la Fase 1; revisar primero las APIs existentes (D3) |
| Accesibilidad, móvil y tema por defecto del mockup | Menor | Corregido en el mockup |
