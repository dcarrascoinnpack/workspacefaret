# Trazabilidad Central — Fase 2: configuración pendiente de TI (D5, D6, D7)

**Nada de esto está aplicado en ningún servidor.** No se publica nada hasta que el propietario lo autorice, y este documento no contiene credenciales. Complementa a [INSTRUCCIONES_TI_FASE1.md](INSTRUCCIONES_TI_FASE1.md): D1, D2, D9, NTP y R6 siguen vigentes.

## Resumen de lo que agrega la Fase 2

- **Una sola tabla:** `dbo.tc_nv` en `formularios_db` (SAP_NEW, .230), con una fila por NV. Guarda la última lectura de apisapfaret de cada NV.
- **Un servicio en segundo plano** dentro de Formularios.Api (.161), que mantiene esa tabla al día de forma incremental.
- **No hay más tablas, tareas programadas, endpoints de lote ni servicios nuevos.**
- **Pallets, producción y conciliación no se guardan:** se calculan al consultar.

## D5 — Cómo se ejecuta la sincronización

**Decisión propuesta:** un `BackgroundService` dentro de Formularios.Api. Descartamos la tarea programada de Windows y el endpoint de lote, porque obligan a mantener una credencial más y un proceso más.

- **Sin `Trazabilidad:ConexionSql`:** el servicio no hace nada y el tablero responde «aún no está configurado». La ficha de la Fase 1 no cambia.
- **Ronda:** corre cada `RondaSegundos` (por defecto 120 s; mínimo 30). Cada ronda es acotada y se puede repetir sin efectos dobles.
- **Cada 15 minutos lista las cabeceras de NV por empresa:**
  - Usa `ventas/notaventa/bandeja`, paginada de a 100: todas las abiertas y todas las emitidas desde el corte.
  - Pide a `despachos/detalle` los documentos nuevos desde la última marca.
- **Relee una NV (2 llamadas: ficha y despacho) solo si:**
  - no está guardada;
  - cambió su fecha de actualización en SAP;
  - tuvo una guía o factura nueva;
  - quedó sin despacho;
  - o está abierta y su última lectura tiene más de 12 h.
- **Tope propio:** nunca usa más de `SapLlamadasRefresco` (40) de las 80 llamadas por ventana de 60 s. Así las fichas siempre conservan al menos 40. Al llegar al tope, la ronda termina y sigue en la siguiente.

**Configuración de IIS en .161 (pool de Formularios.Api):**

| Ajuste | Valor | Motivo |
|---|---|---|
| `startMode` | `AlwaysRunning` | Que el refresco arranque sin esperar una visita. |
| `idleTimeout` | `0` | Si el pool se apaga por inactividad, el refresco se detiene y los datos envejecen. El tablero muestra su antigüedad, pero no se actualizan. |
| `preloadEnabled` (sitio o aplicación) | `true` | Igual que `startMode`. |
| Procesos de trabajo (web garden) | `1` | Con 2 procesos habría 2 refrescos: el doble de llamadas a SAP y anti-reenvío dividido. |

## D6 — Tabla en formularios_db (SAP_NEW, .230)

**Scripts** (probados en una base local aislada con compatibilidad 130, igual a producción):

| Script | Qué hace | Probado |
|---|---|---|
| [sql/01_tc_nv_crear.sql](sql/01_tc_nv_crear.sql) | Crea `dbo.tc_nv`: clave primaria (empresa, doc_entry), índice (empresa, doc_num), CHECK de empresa y de JSON válido. Idempotente. | 2 ejecuciones seguidas sin error |
| [sql/02_tc_nv_permisos.sql](sql/02_tc_nv_permisos.sql) | Rol `tc_refresco` con SELECT, INSERT y UPDATE solo sobre `dbo.tc_nv`, y DENY DELETE. | DELETE → error 229; DDL → error 262; empresa o JSON inválidos → error 547 |
| [sql/99_tc_nv_rollback.sql](sql/99_tc_nv_rollback.sql) | Quita usuario, rol y tabla. | 2 ejecuciones seguidas; deja la base como antes |

**Impacto estimado en .230:**

- **Filas:** una por NV del universo (abiertas, más las emitidas desde el corte, más las NV INNPACK con pallets de la temporada). Estimado: 2.000–3.000 filas.
- **Tamaño medido con datos reales anonimizados:** 2,3 KB promedio por NV INNPACK y hasta 8,6 KB por una NV FARET grande. Total esperado: **10–25 MB**, y menos de 10 MB por año de crecimiento.
- **Escrituras:**
  - En régimen, unas 2.000 actualizaciones al día. Casi todas solo cambian la hora de lectura, porque si el contenido no cambió (mismo hash SHA-256) no se reescribe el JSON.
  - Inserciones: las NV nuevas del día.
- **Lecturas:** un único `SELECT` completo al iniciar la API (algunos MB). Después, el tablero trabaja con la copia en memoria y no consulta SQL.
- **Bloqueos:** cada escritura es una sentencia corta por clave primaria y no hay transacciones largas. No toca ninguna otra tabla.

## D7 — Usuario SQL

- **Un solo login nuevo** (por ejemplo `trazabilidad_api_sql`), miembro del rol `tc_refresco` y de nada más.
- **No usar** `formularios_api_sql` ni ninguna cuenta administrativa.
- **Por qué uno y no dos (lectura y escritura):** el mismo proceso lee y escribe la misma tabla. Dos usuarios no reducirían lo que ese proceso puede hacer, y agregarían una credencial más que custodiar.
- **Cadena de conexión:** va solo en la configuración del servidor (`appsettings.json` de .161), con `Encrypt=True` según el estándar de TI. Nunca va en el repositorio.

## Configuración de Formularios.Api (producción, se suma a la de la Fase 1)

```json
"Trazabilidad": {
  "ConexionSql": "<cadena hacia formularios_db con el usuario de D7>",
  "SapLlamadasRefresco": 40,
  "RondaSegundos": 120
}
```

## D1 — Rutas adicionales del consumidor apisapfaret

Se suman a la lista blanca de la Fase 1, solo GET:

- `GET /api/ventas/notaventa/bandeja` — scope `ventas:read`.
- `GET /api/despachos/detalle` — scope de logística (el mismo que `despachos/resumen`).

**Consumo esperado:**

- **Carga inicial:** unas 2 llamadas por NV, a 40 por minuto como máximo. Con 3.000 NV, alrededor de 2,5 h, una sola vez.
- **En régimen:**
  - unas 25 llamadas cada 15 min por los listados;
  - más las relecturas de las NV abiertas cada 12 h;
  - en promedio, menos de 6 llamadas por minuto.

## Al publicar (con autorización expresa)

1. **TI** ejecuta `01` y `02` en `formularios_db`, crea el login y lo agrega al rol.
2. **API en .161:**
   - archivos nuevos `Services/TrazabilidadAlmacen.cs`, `Services/TrazabilidadRefresco.cs` y `Services/TrazabilidadTablero.cs`;
   - archivos modificados `Trazabilidad*` y `Program.cs`;
   - configuración `ConexionSql`.
3. **Workspace en .70:**
   - nuevos `modules/trazabilidad/_ui.php` y `modules/trazabilidad/tablero/index.php`;
   - modificados `modules/trazabilidad/index.php` y `_api.php`, `includes/sidebar.php`, `config/aplicaciones.php` y `assets/css/formularios/admin-formularios.css`.
4. **Reversa:**
   - quitar `ConexionSql` y reciclar el pool;
   - ejecutar `99_tc_nv_rollback.sql`;
   - restaurar los archivos respaldados.
   - La Fase 1 sigue funcionando sin la tabla.
