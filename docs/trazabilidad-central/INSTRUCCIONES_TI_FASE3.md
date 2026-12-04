# Trazabilidad Central — Fase 3: configuración pendiente de TI y comportamiento en IIS

**Nada de esto está aplicado en ningún servidor.** No se publica nada hasta que el propietario lo autorice, y este documento no contiene credenciales. Complementa a [INSTRUCCIONES_TI_FASE1.md](INSTRUCCIONES_TI_FASE1.md) y [INSTRUCCIONES_TI_FASE2.md](INSTRUCCIONES_TI_FASE2.md): D1, D2, D3, D5, D6, D7, D9, NTP y R6 siguen vigentes.

## Qué agrega la Fase 3

- **Sin tablas nuevas, sin servicios nuevos, sin credenciales nuevas.**
- **Una columna** `alertas` (JSON, admite nulos) en `dbo.tc_nv`, con el historial de diferencias de cada NV. Ya está incluida en `sql/01_tc_nv_crear.sql`: el script es idempotente y, si la tabla ya existe, solo agrega la columna y su `CHECK (ISJSON)`.
- **Permisos:** los mismos del rol `tc_refresco` (`sql/02`). El refresco solo actualiza esa columna con un `UPDATE` (ya concedido).
- **Turno del refresco:** el refresco usa `sp_getapplock`, que no necesita permisos adicionales. Probado con un usuario que solo pertenece a `tc_refresco`.
- **Un endpoint firmado más** en Formularios.Api: `GET api/trazabilidad/diferencias`. Usa la misma clave, el mismo anti-reenvío y el mismo límite por usuario que la ficha y el tablero.

## Protección contra publicaciones accidentales (ya aplicada en el código local)

Formularios.Api no tiene Git, y otras entregas compilan y publican desde la misma carpeta. Por eso todo el código de Trazabilidad queda **fuera del build por defecto**:

- `Formularios.Api.csproj` excluye `Controllers|DTOs|Services|Settings/Trazabilidad*.cs` salvo con `-p:Trazabilidad=true`.
- `Program.cs` registra los servicios de Trazabilidad solo dentro de `#if TRAZABILIDAD`.
- **Verificado:** un `dotnet publish -c Release` normal genera una DLL sin ningún tipo de Trazabilidad; con `-p:Trazabilidad=true` los incluye. En los dos casos el publish no incluye `appsettings*.json`.
- Quedó un aviso en el `CLAUDE.md` de Formularios.Api para que ninguna otra sesión borre los archivos ni publique con la marca.
- **Al publicar Trazabilidad**, con autorización expresa: `dotnet publish -c Release -p:Trazabilidad=true`. Sin la marca, el paquete sale igual que producción.

## Comportamiento del refresco dentro de IIS (.161)

El refresco es un `BackgroundService` dentro del proceso de Formularios.Api (hosting in-process). Cómo se comporta en cada situación:

| Situación | Qué pasa | Riesgo y mitigación |
|---|---|---|
| **Arranque o reinicio del pool** | Carga las NV guardadas desde `tc_nv` (sin llamar a SAP) y retoma. El listado empieza de cero y la marca de despachos vuelve a 7 días atrás. | Ningún dato se pierde: la tabla es la memoria. El primer listado gasta unas pocas llamadas extra. |
| **Apagado por inactividad** (`idleTimeout`, 20 min por defecto) | El refresco se detiene hasta la próxima visita. | Los datos envejecen; el tablero y el panel muestran su antigüedad. Mitigación D5: `startMode=AlwaysRunning`, `idleTimeout=0`, `preloadEnabled=true`. |
| **Reciclaje con solapamiento** (por defecto en IIS: el proceso nuevo arranca antes de que termine el viejo) | Durante unos segundos hay dos procesos. **Solo uno refresca:** el turno es un bloqueo de aplicación de SQL Server (`sp_getapplock`, exclusivo, de sesión, sin espera). El otro solo recarga su copia en memoria desde la tabla. | No hay llamadas a SAP duplicadas ni escrituras dobles. El proceso que recupera el turno recarga la tabla antes de escribir. Si el proceso con el turno muere, SQL Server libera el bloqueo al cortarse la conexión y el otro lo toma en la ronda siguiente (probado). |
| **Detención o reciclaje en medio de una ronda** | La ronda se cancela. Cada escritura es una transacción con `XACT_ABORT`: queda completa o no queda. | Sin filas a medias: el historial de una ronda también se escribe en una sola transacción. El turno usa una conexión fuera del pool, así que al cerrarse la sesión SQL Server libera el bloqueo aunque la liberación explícita falle. |
| **Web garden por error** (`maxProcesses` > 1) | El turno sigue impidiendo refrescos dobles. | Quedan dos efectos: las fichas de cada proceso usan su propio tope de 80 llamadas por minuto (hasta 160 en total frente a los 100/min de apisapfaret) y el anti-reenvío queda dividido por proceso. **Mantener `maxProcesses = 1` (D5).** |
| **Dos servidores con la misma base** | Igual que el web garden: un solo refresco. | Hoy no aplica: Formularios.Api corre solo en .161. |
| **apisapfaret o SPAD caídos** | La ronda termina tras 3 fallas seguidas; las NV quedan para la próxima. Con Paletizado caído, el historial **no se toca**: no saber no significa que la diferencia esté resuelta. | El panel muestra «Paletizado no disponible» con gravedad alta y nunca usa ceros. |

**Impacto en .230 (SQL Server):**
- Una lectura completa de `tc_nv` al arrancar.
- Por ronda (cada 120 s): una conexión corta (sin pool) para `sp_getapplock`, más los `UPDATE` de las NV que cambiaron.
- El historial solo escribe las NV cuyas diferencias cambiaron. La primera vez escribe una vez por NV con diferencias (en local: 24 de 149).

## Q10 — Criterio de gravedad (pregunta nueva, para el propietario y Operaciones)

El panel usa un **criterio inicial**, publicado en la misma página como pendiente de confirmar. No está validado con el negocio:

- **Sobre-despacho y sobrantes:** gravedad alta desde 20 pallets equivalentes, media desde 5 y baja por debajo de 5.
- **Los demás tipos tienen gravedad fija:**
  - artículo fuera de la NV, NV repetida, pallets sin cantidad, conversión (Q1) e intercompañía (Q4): media;
  - diferencia menor, control cruzado de pallets declarados e intercompañía sin NV identificada: baja.

Pregunta: ¿son correctos esos umbrales y gravedades, o Operaciones prefiere otros? Cambiarlos es una línea por tipo, en `TrazabilidadTablero.TiposAlerta`.

**Limitación nueva (no es una regla de negocio):** las NV INNPACK emitidas antes del inicio del registro de pallets considerado (`CortePaletizado`) no se comparan con su despacho, porque pudieron tener pallets anteriores que no se leen. Se muestran como «NV anterior al registro de pallets» (falta un dato), en la ficha, el tablero y el panel.

## Al publicar (con autorización expresa; después de la Fase 2)

1. **TI** ejecuta `sql/01` (agrega la columna si la tabla ya existe) y `sql/02` sin cambios.
2. **API .161:** `dotnet publish -c Release -p:Trazabilidad=true`, con los archivos `Trazabilidad*`, `Program.cs` y `Formularios.Api.csproj` del respaldo de la Fase 3.
3. **Workspace .70:**
   - nuevo `modules/trazabilidad/diferencias/index.php`;
   - modificados `modules/trazabilidad/_api.php`, `_ui.php`, `index.php` y `tablero/index.php`, `includes/sidebar.php`, `config/aplicaciones.php` y `assets/css/formularios/admin-formularios.css`.
4. **Reversa:** restaurar los archivos respaldados. Quitar solo la columna: `ALTER TABLE dbo.tc_nv DROP CONSTRAINT CK_tc_nv_alertas; ALTER TABLE dbo.tc_nv DROP COLUMN alertas;`. La reversa completa es `sql/99`. **Se pierde el historial de detecciones**, que es lo único de Trazabilidad que no es una copia de SAP.
