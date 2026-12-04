# Trazabilidad Central — Fase 1: buscador y ficha 360° (cierre técnico)

Estado al 2026-12-04: **desarrollada y validada solo en local**. El usuario aprobó el cierre técnico. **No está publicada.** Diseño de referencia: [DISENO_V2.md](DISENO_V2.md). Configuración de TI: [INSTRUCCIONES_TI_FASE1.md](INSTRUCCIONES_TI_FASE1.md).

## Qué hace

- **Búsqueda:** por NP/OT, NV FARET o NV INNPACK. Es solo lectura y se consulta al momento, sin tablas propias.
- **Fuentes de cada cifra:**
  - SAP, solo a través de apisapfaret.
  - Paletizado y la ruta de fabricación FPS, a través de dos endpoints de SPAD verificados que no cruzan el linked server.
  - Calidad (decisión D3) y el producido (requisito R6) se muestran como **No disponible**.
- **Tipo de dato:** cada cifra lleva su tipo (Real, Documental, Estimado o No disponible) y, cuando corresponde, su confianza y su fórmula.
- **Pendientes:** la regla de conversión de Trumao (pregunta Q1) y el saldo intercompañía (pregunta Q4) aparecen como pendientes, nunca como hechos.

## Arquitectura

```
Workspace (PHP, servidor) --GET firmado HMAC + nonce--> Formularios.Api api/trazabilidad/ficha
Formularios.Api --GET--> apisapfaret (SAP) y SPAD (procesos-np, kpi/paletizado)
```

- **Workspace:**
  - `modules/trazabilidad/index.php` es la página.
  - `modules/trazabilidad/_api.php` hace la llamada firmada; la clave vive en `config/secrets.php` como `API_TRAZABILIDAD_SIGNING_KEY`.
  - El módulo se registra con la clave `trazabilidad_central` en `config/modulos.php`, `config/aplicaciones.php` e `includes/sidebar.php`.
  - El bloque de estilos `tc-*` está al final de `admin-formularios.css` y usa solo tokens, así que sirve en los dos temas.
- **Formularios.Api** (no tiene Git; hay respaldo fuera del repo): `Controllers/TrazabilidadController.cs`, `Services/TrazabilidadService.cs`, `Services/TrazabilidadFuentes.cs`, `DTOs/TrazabilidadDtos.cs`, `Settings/TrazabilidadSettings.cs` y el registro en `Program.cs`.

## Seguridad

- **Firma:** HMAC-SHA256 sobre ts, nonce, método, ruta con consulta y usuario (`username`), comparada en tiempo constante.
- **Anti-reenvío:**
  - Cada nonce se acepta una sola vez.
  - La tolerancia de reloj es de 60 s.
  - Se rechazan las firmas emitidas antes del arranque del proceso, así que un reciclaje del pool de IIS no reabre la ventana.
- **Permiso efectivo en servidor:** `requireModuleAccess('trazabilidad_central')`.
- **Validación:** el número acepta solo `^[0-9]{1,9}$`; el tipo y la empresa pasan por una lista blanca.
- **Salida:** todo se escapa con `htmlspecialchars`.
- **Llamadas salientes:**
  - URL tomadas solo de la configuración, con HTTPS (HTTP únicamente hacia la propia máquina).
  - Sin seguir redirecciones, para que las credenciales no viajen a otro host.
- **Límites:**
  - 20 fichas por minuto por usuario.
  - SAP: 80 llamadas en cualquier ventana de 60 s y 4 simultáneas. apisapfaret tiene una ventana fija de 100 por minuto por consumidor.
  - Plazo total de la ficha: 40 s.
  - Caché de 5 min (12 h para DocNum → DocEntry).
  - Disyuntor de 60 s por fuente caída.

## Validación (local, con datos reales anonimizados como fixtures fuera de Git)

| Prueba | Resultado |
|---|---|
| Suite de la API (funcionales, fallas de fuente, seguridad, límites, rendimiento) | 49/49 |
| Tabla de verdad: 51 NV INNPACK de la temporada frente a la clasificación del diseño | 51/51 iguales |
| Navegador con login real: permisos (403 sin módulo), buscador, enlaces, errores, temas claro y oscuro, 390/1024/1440 px | OK |
| Regresión de Workspace: 15 módulos, `tests/aplicaciones_test.php`, `tests/sap_ui_test.php` (85) | OK |
| Reenvío de firma después de reiniciar la API | 401 (antes del ajuste, 200) |
| Carga: 51 fichas simultáneas | 79 llamadas a SAP en 60 s (tope 80), máx. 4 simultáneas, sin errores |
| Aislamiento | PHP y API con proxy inexistente para todo host que no sea local; `api.faret.cl` inalcanzable durante las pruebas |

## Revisión independiente

- **Hallazgos críticos:** ninguno.
- **Importantes, corregidos:**
  - Paletizado caído ya no se confunde con "sin pallets".
  - Paletizado se lee en tramos de 90 días y una falla queda en un disyuntor.
  - División por cero con 0 unidades.
  - Mismo criterio de artículo para pallets y líneas.
  - NV a un cliente del grupo: fuera de alcance.
  - Guías sin facturar.
  - Saldo intercompañía sin despacho completo.
  - Plazo total de la ficha.
  - DocNum ambiguo.
  - Redirecciones con credenciales.

## Pendientes (no bloquean el desarrollo; sí la publicación)

- **D1:** consumidor propio de apisapfaret.
- **D2:** token acotado de SPAD.
- **D3:** fuente de Calidad.
- **D9:** clave HMAC.
- **NTP:** sincronizar .70 y .161.
- **R6:** producido de SPAD.
- **Preguntas Q1 y Q4** a Producción y Logística.
