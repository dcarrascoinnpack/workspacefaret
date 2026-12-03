# Control de Insumos: NP y formulario simplificado (2026-12-03)

Publicado el 2026-12-03. Commit `1e7e022` (sin push). No se escribe en SAP ni se crean registros de prueba en producción.

## Alcance

- **Formulario QR** (`modules/insumos/captura/`):
  - Campo NP opcional, solo números (hasta 10 dígitos).
  - Orden de los campos: Empresa → NP → Insumo → Cantidad → Operador.
  - Observación plegada tras "+ Agregar observación".
  - Los últimos 5 insumos usados en el teléfono aparecen como accesos rápidos (`localStorage` `ins-captura-recientes`).
  - Empresa y operador recordados en una línea ("Registras como … · Cambiar").
  - "Registrar otro" conserva empresa, operador y NP.
  - Se quitaron los textos "(opcional)".
- **Panel** (`modules/insumos/`):
  - Columna NP en capturas y consumos.
  - Filtro exacto por NP; el buscador de texto también encuentra la NP.
  - NP editable al editar captura o consumo y en el registro manual.
  - Al aprobar una captura, su NP pasa al consumo.
- **Exportaciones Excel/PDF:**
  - Columna NP.
  - NP en "Filtros aplicados" y en el nombre del archivo.
  - Resumen "Consumo por NP", que incluye una fila "(sin NP)".
  - El stock no cambia.

## Base de datos (ejecutado por TI, 2026-12-03 09:21)

- Script: `sql/06_np.sql` (rollback: `sql/06_np_rollback.sql`).
- Agrega `np VARCHAR(10) NULL` a `ins_capturas` y `ins_salidas`.
- Crea las restricciones CHECK `CK_ins_*_np` (solo dígitos, 1 a 10).
- Crea los índices `IX_ins_*_np`.
- Conteos sin cambios: capturas 34/34, salidas 30/30.
- Respaldo previo: `formularios_db_antes_ins_20261203_092100.bak` (verificado con RESTORE VERIFYONLY + CHECKSUM).
  - SHA256 `B6B4C819F41FC6345EE0CC25A67C00B45CC9DF8E2F7667722880938417820B96`.

## API (Formularios.Api, .161)

- Cambios solo en `DTOs/InsumosDto.cs`, `Services/InsumosService.cs` y `Repositories/InsumosRepository.cs`. El controlador no cambió y no hay dependencias nuevas.
- Se copiaron solo `Formularios.Api.dll` y `.pdb`. `appsettings.json` no se tocó.

| Archivo | Antes | Después |
|---|---|---|
| Formularios.Api.dll | `cd20df2798c6ed83…` | `8c06ef939aa52268…` |
| Formularios.Api.pdb | `b0beb84be3101520…` | `74901aeddf275910…` |

- **Interrupción:** unos 5 s con `app_offline.htm` (renombrado a `app_offline.htm.usado_20261203_092243`). La primera respuesta llegó en 1,4 s a las 09:23:37.
- Respaldo: `C:\API WEB\api\formularios\_backup_deploy_insumos_np_20261203_092243\` (dll, pdb, exe, deps.json; hashes verificados).

## Portal (.70)

- 8 archivos copiados a las 09:23:59–09:24:02, con hashes verificados. Copia contra lo servido por HTTPS: idéntica.
- Antes de copiar, producción coincidía con `deb217e`; las únicas diferencias eran de fin de línea.
- Respaldo: `C:\Paginas Web\workspace\_backup_deploy_insumos_np_20261203_092243\` (8 archivos, hashes verificados).

## Pruebas

- **Locales (API nueva + LocalDB desechable + páginas PHP reales):**
  - Formulario: NP solo dígitos, accesos rápidos, modo compacto, observación y "Registrar otro".
  - Panel: columna, filtro exacto, búsqueda parcial, validación en edición y NP copiada al aprobar.
  - Excel/PDF con columna y resumen por NP.
- **Producción, solo lectura:**
  - Formularios.Api responde 200 antes y después en insumos público, catálogos, desgaje, cpm y pilas-cartulina.
  - Formulario QR real: etiquetas correctas, NP solo dígitos, búsqueda SAP real, sin errores de página. No se envió nada: todos los POST estaban bloqueados en la prueba.
  - Panel, stock y `api.php` siguen exigiendo sesión (302/302/401).

## Reversión (portal primero, luego API; las columnas SQL se conservan)

1. Portal: copiar el contenido de `_backup_deploy_insumos_np_20261203_092243` sobre `C:\Paginas Web\workspace`.
2. API: crear `app_offline.htm`, copiar el dll y el pdb del respaldo, y renombrar `app_offline.htm`.

La API anterior funciona con las columnas nuevas: simplemente las ignora.

## Pendientes

- Validación del usuario con sesión real: panel (columna NP, filtro, buscador, edición) y exportaciones Excel/PDF.
  - La extensión de Chrome no estaba conectada y no se usan credenciales de usuarios.
- Push de `deb217e` y `1e7e022` a GitHub (cuenta dcarrascoinnpack).
- Compatibilidad: una pestaña de admin abierta antes del despliegue (JS viejo en caché) que edite una captura o consumo enviaría el cambio sin NP y la borraría. Basta con recargar la página.
