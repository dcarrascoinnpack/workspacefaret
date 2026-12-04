# Trazabilidad Central — Fase 3: punto de retoma (pausa 2026-12-04)

**Estado:** desarrollo local en curso. No hay nada publicado: ni migraciones productivas ni reinicios. Rama `feature/trazabilidad-central-fase3`.

## Hecho

- **Protección contra publicaciones accidentales en Formularios.Api** (que no tiene Git):
  - Trazabilidad queda fuera del build salvo que se compile con `-p:Trazabilidad=true`.
  - `Program.cs` registra sus servicios dentro de `#if TRAZABILIDAD`.
  - Quedó un aviso en su `CLAUDE.md`.
  - Verificado: un build normal compila y no incluye Trazabilidad.
- **Comportamiento en IIS:** documentado en [INSTRUCCIONES_TI_FASE3.md](INSTRUCCIONES_TI_FASE3.md).
  - El turno se toma con `sp_getapplock` en una conexión sin pool.
  - Al recuperar el turno, recarga los datos.
  - El historial se escribe en una sola transacción.
- **Las 4 NV que aparecían como «Sin leer»** (26600, 15882, 216096, 215178):
  - **Corrección a lo informado antes:** no estaban «Sin leer». Son NV sin despacho SAP en los fixtures locales: la Fase 0 no capturó ese dato y el servidor de pruebas responde 502.
  - Es una limitación de los datos de prueba, no de SAP real.
  - Ahora se muestran como «Despacho SAP no disponible», con clase FUENTE.
- **Panel `modules/trazabilidad/diferencias/`:**
  - Clasifica por clase (DIFERENCIA / REGLA / FUENTE), gravedad, empresa, planta, confianza y tipo.
  - Incluye el historial (columna JSON `alertas` en `tc_nv`; las resueltas se guardan 90 días) y una franja de alertas en el tablero.
- **Revisión independiente:** sin hallazgos críticos. Se corrigieron los 2 importantes y los 7 menores:
  - Una NV ambigua ya no cierra su historial.
  - Las NV INNPACK anteriores al corte de pallets pasan a «ANTERIOR_AL_CORTE» y ya no generan sobre-despachos falsos.
  - Recarga de datos al recuperar el turno.
  - Historial en una transacción.
  - Conexión del turno sin pool.
  - El filtro de gravedad ya no mezcla las de clase FUENTE.
  - Una NV solo entra al historial si se leyó antes de la consulta de pallets.
  - Sin enlace a la ficha en las NV ambiguas.
  - Se eliminó código muerto (`UltimaRonda`, `Universo`) y los chips quedaron simétricos.

## Pruebas (después de las correcciones)

| Suite | Resultado |
|---|---|
| `pruebas_fase3.py` (panel, seguridad, rendimiento) | 41/41 |
| `pruebas_fase2.py` (tablero) | 42/42 |
| `aplicaciones_test.php` / `sap_ui_test.php` | OK / 85 sin fallas |
| Historial con un caso inyectado (cierre, purga a 90 días, conserva) | OK |
| Turno tomado por otra sesión (cero escrituras; retoma al liberarse) | OK |
| Paletizado caído (alerta global; historial intacto, mismo hash) | OK |
| `pruebas.py` (Fase 1, 49) | **Pendiente en frío** |

`pruebas.py` se interrumpió en 28 OK y 4 FALLA. Las 4 fallas son las conocidas de la caché tibia de pallets: hay que correrla con la API recién arrancada.

## Pendiente para el lunes

1. Reiniciar el entorno local (fixtures 8790, API 5301 con `-p:Trazabilidad=true`, PHP 8080) y correr `pruebas.py` en frío.
2. Agregar a `pruebas_fase3.py` casos para `ANTERIOR_AL_CORTE` y para la NV ambigua, si los fixtures lo permiten.
3. Prueba con dos procesos (API en 5301 y 5302): verificar que solo uno refresque.
4. Volver a tomar las capturas (oscuro, claro y móvil) con las correcciones.
5. Escribir `INFORME_FASE3.md` con resumen ejecutivo, capturas, pruebas, riesgos y dictamen, y actualizar el `CLAUDE.md` del repo.
6. Hacer el respaldo final de Formularios.Api. El respaldo de hoy, con manifiesto SHA-256, está en `_trazabilidad_central_fase01/respaldos/formularios_api_fase3_20261204/`.

Siguen vigentes D1–D3, D5–D7, D9, R6, Q1, Q4 y Q10 (criterio de gravedad por confirmar).
