# Control de Insumos - Fase 1 (analisis y preparacion)

> **Actualizado por `INFORME_FASE2.md`:** las secciones 2, 3 y 6 de este documento quedaron obsoletas (cambio el modelo de stock y los scripts).

Fecha: 2026-12-02. Estado: **nada ejecutado**. Solo lectura sobre SAP; scripts preparados sin correr.

## 1. Inventario consolidado (verificado, SELECT acotados)

Los codigos de grupo SAP **no coinciden entre empresas**; nunca filtrar por numero fijo.

| Concepto | FARET (FARET_PRODUCCION) | INNPACK (INNPACK_PRODUCCION) |
|---|---|---|
| Insumos | 102 - 5.081 art., 1.548 con stock | 101 - 4.565 art., 437 con stock |
| Semielaborados | 103 - 111.596 (6 con stock) | 105 - 11 (0 con stock) |
| Terminados | 104 - 30.869 (274 con stock) | 102 - 6.848 (89 con stock) |
| Papeles | 110 - 35 (20 con stock) | 103 - 670 (226 con stock) |
| Otros | 101 Cartulinas 2.728, 108 Pliegos, 112 Repuestos, etc. | 104 Activos fijos, 100 Articulos |
| Insumos que manejan lote | 1.213 | 303 |

**Familias** (codigo `2001` + 3 digitos): sirven como pista, **no como regla**. En FARET `2001001` es casi puro adhesivo (48 art., 13 con stock). En INNPACK `2001001` mezcla adhesivos y tintas (76 art.), y hay adhesivos en `2001003` y `2001101`. Ademas el grupo "Insumos" incluye tintas, barnices, cintas, pallets, ropa y repuestos. Conclusion: el catalogo `ins_insumos` debe ser **curado por el administrador**.

**Adhesivos con stock, ejemplos reales:**
- FARET: SAMTACK SP 78.000 KG (`BODEGA11/EUROPA/PATIO`), HOT MELT TERMOPACK 85 2.232 KG, KEMITEK 1596-M 1.965 KG (`FARET/PATIO` y `FARET/PRODUCCION`), 3885 E 300 KG (`FARET/INSUMOA/102`), silicona en barra 1.610 UN. Todo en `Bodega11`.
- INNPACK: HARTING TT-420 21.000 KG, ITALQUIM SG-3700 10.000 KG, SG-1090 1.000 UN (`BODEGA11/INNPACK`), HOT MELT KM-108 25 kg (`BODEGA11/SFM/BODEGA2`). Los adhesivos de INNPACK con stock son pocos; algunos manejan lote.

**Unidades:** UN, KG/kg (en INNPACK con minuscula), LT, CJ/CJA, MT, RLL y otras; ademas hay articulos con unidad vacia o `None`. Mostrarla como viene de SAP; no inferir equivalencias.

**Bodegas:** casi todo el stock de insumos esta en `Bodega11` (FARET 1.514 art.; INNPACK 388 art.; INNPACK tambien tiene una bodega `11 PLANTA`). Ambas empresas tienen ubicaciones (bins). No aplica filtrar por stock positivo: el buscador debe incluir articulos con stock 0.

**Movimientos historicos (acotado, verificado):**
- `OINM` (kardex) es un heap sin indices: **no se consulta**.
- `OIGE`/`IGE1` (salidas de mercancia) tiene indices y fecha: en 60 dias hay 1.351 documentos FARET y 432 INNPACK; ejemplo real de salidas de adhesivos el 2026-11-23 con comentario libre ("G. SALAS", "SFM"). Una consulta por `DocDate` + `ItemCode` es rapida y segura.
- apifaret **no expone** movimientos. La conciliacion automatica requeriria un endpoint nuevo; queda para despues, como se decidio (manual).

## 2. Estructura propuesta (en `sql/02_crear_tablas.sql`)

Seis tablas + una vista, todas `ins_`, en `formularios_db`, sin tocar tablas existentes.

| Tabla | Rol |
|---|---|
| `ins_insumos` | Catalogo curado (`empresa`, `item_code` unicos), copia de descripcion, grupo, familia, unidad, lotes |
| `ins_stock_base` | Stock de partida y ajustes. Solo se insertan filas; una vigente por insumo |
| `ins_conciliaciones` | Stock SAP vs preliminar, diferencia calculada, base nueva |
| `ins_capturas` | Lo que llega del formulario publico. `clave_envio` GUID unico. No descuenta |
| `ins_salidas` | Salidas/pre-consumo. Folio `IS-000001` calculado del id (no usa `correlativos_formularios`). `rowversion` para ediciones concurrentes |
| `ins_historial` | Auditoria JSON antes/despues |
| `ins_v_stock_preliminar` | Vista del saldo |

Decisiones de diseno:
- Cantidades `DECIMAL(18,4)`, `CHECK` > 0, empresa con `CHECK` FARET/INNPACK en todas las tablas.
- **Saldo preliminar = base vigente - salidas registradas creadas despues de esa base.** Nada se acumula: editar o anular una salida corrige el saldo solo.
- **Sin doble descuento respecto de SAP:** al conciliar se adopta el stock SAP como nueva base; las salidas anteriores quedan absorbidas y marcadas con `conciliacion_id`.
- Antiduplicado: `UQ(clave_envio)`, una captura genera maximo una salida, una base vigente por insumo.
- Eliminacion logica: las salidas se anulan (estado + motivo + quien + cuando); las capturas se rechazan. No hay DELETE.
- Sin acentos y sin funciones nuevas (compatible SQL Server 2016+; el servidor es 2019).

## 3. Scripts (`docs/control-insumos/sql/`)

1. `01_validacion_previa.sql` - solo SELECT: base, version, permisos, objetos libres.
2. `02_crear_tablas.sql` - crea todo con `IF OBJECT_ID ... IS NULL`; idempotente.
3. `03_verificacion.sql` - objetos, restricciones, indices, tablas vacias, nada ajeno modificado.
4. `04_rollback.sql` - elimina solo `ins_`; **se niega a borrar si hay datos** salvo `@forzar = 1`.

**No pude ejecutarlos ni compilarlos aqui** (la herramienta de SQL solo permite SELECT y no accede a `formularios_db`). Estan revisados a mano pero sin prueba de sintaxis: la verificacion real es el paso 01/02 de TI.

## 4. Flujo funcional simplificado

- **Formulario movil (QR generico, publico):** empresa, insumo (buscador del catalogo; muestra unidad), cantidad, operador (texto), observacion opcional. Sin login. Guarda en `ins_capturas` como PENDIENTE.
- **Panel (login, nivel ver/gestionar, clave de modulo propia):**
  1. Catalogo: buscar en SAP (filtros empresa, grupo, familia, con o sin stock) y agregar a `ins_insumos`.
  2. Bandeja: aprobar (crea salida) o rechazar con motivo.
  3. Salidas: registrar manual, editar, anular.
  4. Stock preliminar: base inicial y ajustes con motivo obligatorio.
  5. Conciliacion manual: comparar con SAP, adoptar o no.
  6. Historial.
- La captura **no descuenta** hasta aprobarse.

## 5. Riesgos y decisiones pendientes

Riesgos:
- Formulario publico en Internet: spam o datos falsos. Mitigacion: `clave_envio`, limite por IP, lista blanca de insumos, y que nada descuente sin aprobar.
- `operador` es texto libre, no identidad.
- Un solo saldo por insumo/empresa; SAP puede tener varias bodegas.
- Si se consume en SAP sin registrar aqui, el saldo preliminar se desfasa hasta conciliar.
- `formularios_db` no era visible para mi usuario de lectura: **colacion y nivel de compatibilidad sin verificar** (las bases SAP son CP850_CI_AS, nivel 100; los scripts evitan lo que dependa de eso).

Decisiones indispensables:
1. ¿El stock preliminar es por insumo (propuesto) o por insumo y bodega?
2. ¿Que insumos entran al catalogo inicial: solo adhesivos o tambien otras familias?
3. ¿Se registra lote cuando el articulo lo maneja? (propuesto: no en esta etapa)
4. ¿Quien aprueba capturas y con que nivel de modulo?
5. Limite de envios por IP aceptable para planta.

## 6. Instrucciones para TI (ejecucion posterior, tras autorizacion)

1. Conectarse a SAP_NEW (192.168.1.230) en SSMS con `AD\Administrador`, base `formularios_db`.
2. Respaldo de la base (o confirmar el vigente).
3. Ejecutar `01_validacion_previa.sql`: todo OK/libre. Si algo dice ERROR o YA EXISTE, detenerse.
4. Ejecutar `02_crear_tablas.sql` completo (SSMS, no sqlcmd por defecto).
5. Ejecutar `03_verificacion.sql`: 7 objetos OK, tablas en 0 filas, sin objetos ajenos modificados.
6. Informar el resultado. Los permisos del usuario de aplicacion (`formularios_api`) se otorgan en un paso aparte, junto con la API.
7. Marcha atras: `04_rollback.sql` (con tablas vacias no requiere `@forzar`).
