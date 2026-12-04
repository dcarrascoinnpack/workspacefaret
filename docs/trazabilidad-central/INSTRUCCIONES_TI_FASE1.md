# Trazabilidad Central — Fase 1: configuración pendiente de TI

Esta configuración **no está aplicada en ningún servidor** y no se publica nada hasta que el propietario lo autorice. Ninguna credencial aparece en este documento.

## D1 — Consumidor apisapfaret propio (servidor .161, configuración de apisapfaret)

- **Nombre:** `trazabilidad-central`, con clave nueva y exclusiva (no reutilizar la de Workspace).
- **Modo:** Enforce, con lista blanca exacta de rutas, solo GET:
  - `GET /api/ventas/notaventa/buscar` — scope `ventas:read`
  - `GET /api/ventas/notaventa/{docEntry}` — scope `ventas:read`
  - `GET /api/documentos/notaventa/{docEntry}/despacho` — scope `logistica:read`
- **Empresas:** FARET e INNPACK.
- **Cuota:** la del consumidor (100/min). Formularios.Api se limita a 80 llamadas en **cualquier** intervalo de 60 s (ventana deslizante) y a 4 simultáneas. apisapfaret usa una ventana fija de 100/min con su propio reloj: una ventana fija también en Formularios.Api permitiría hasta el doble en el cruce de minutos. Una ficha usa hasta 21 llamadas sin caché; la búsqueda DocNum → DocEntry queda en caché 12 h y la ficha y el despacho 5 min. **El consumidor debe ser exclusivo:** si se compartiera con Workspace, la suma podría superar 100/min.
- **Fuera de alcance:** `inventario:read` no se otorga en la Fase 1.

## D2 — Token acotado de SPAD (`Internal:ScopedTokens` de la API de SPAD en .161)

- **Rutas:** solo `/api/plan/procesos-np` y `/api/plan/kpi/paletizado`. Ambas se verificaron en el código de `origin/main` 3e0ef72:
  - leen únicamente tablas FPS (`ZZZProcesosProductivos`, `ZZZMateriasPrimasOT`, `ZZZListaMaquina`, `ZZZMasterOT`);
  - y el MySQL `registro_paletizado`, sin vistas que crucen el linked server.
- **Método:** `GET`. **IP permitida:** la de .161 (Formularios.Api). **Vencimiento:** 180 días.
- **Rutas excluidas a propósito:** `orden-fabricacion`, `kpi/trazabilidad-np`, `kpi/integral-np`, `kpi/liberaciones-np` y `kpi/traslado-pliegos`. Leen `dbo.OITM` (vista que cruza el linked server a SAP) o la copia comercial de SAP `[plan].FactComercial*`.

## D9 — Clave HMAC del módulo

- **Generación:** una clave aleatoria nueva de al menos 32 bytes.
- **Dónde va:**
  - en `config/secrets.php` de Workspace (.70) como `API_TRAZABILIDAD_SIGNING_KEY`;
  - en la configuración de Formularios.Api (.161) como `Trazabilidad:SigningKey`.
- No se reutiliza la clave de Extintores ni la de Insumos.

## Sección de configuración de Formularios.Api (producción, `appsettings.json` del servidor)

```json
"Trazabilidad": {
  "SigningKey": "<D9>",
  "ToleranciaSegundos": 60,
  "SpadBaseUrl": "<URL interna de la API de SPAD>",
  "SpadToken": "<D2>",
  "ApiFaretBaseUrl": "https://api.faret.cl/apifaret/api/",
  "ApiFaretKey": "<D1>",
  "SapLlamadasPorMinuto": 80,
  "FichasPorMinutoUsuario": 20,
  "CortePaletizado": "2026-07-01",
  "ReglasConversion": [
    { "ItemCode": "4722007000002", "Cliente": "C766097316", "Factor": 0.5, "Estado": "PROPUESTA",
      "Descripcion": "Escaneo TAPA + BASE = piezas; SAP vende juegos (pregunta Q1)" }
  ]
}
```

- **Sin esta sección:** el módulo responde "no está configurado" y no afecta a ningún otro módulo de la API.
- **Regla de Trumao:** solo pasa a `"CONFIRMADA"` cuando Producción responda la pregunta Q1.

## Requisito R6 a SPAD (no bloquea la Fase 1)

- **Qué se pide:** una variante de `procesos-np` que agregue la cantidad planificada (`ZZZProcesosProductivos.CantidadTotal`) y el producido (`ZZZDASHBOARD_PRODUCCIONES.CANTIDAD_PRODUCCION` por `Id_Proceso`).
- **Restricción:** sin `dbo.OITM` ni `[plan].FactComercial*`.
- **Sin R6:** la ficha muestra "Producido: No disponible".

## Al publicar (con autorización expresa)

1. **Orden:** primero la API en .161 (nuevos `Controllers/TrazabilidadController.cs`, `Services/Trazabilidad*.cs`, `DTOs/TrazabilidadDtos.cs`, `Settings/TrazabilidadSettings.cs` y `Program.cs`) y después Workspace en .70.
2. **No publicar** el `appsettings.Development.json` local: tiene claves de prueba que solo sirven contra el servidor de datos de prueba.
3. **Acceso:** al publicar, solo `admin_ti` ve el módulo. El acceso se concede por usuario en el panel (clave `trazabilidad_central`, nivel `ver`).

## Riesgos aceptados y controles pendientes

- **Anti-reenvío.** Cada nonce se acepta una sola vez y se recuerda en la memoria del proceso. Desde el 2026-12-04 la API también rechaza las firmas emitidas antes de que arrancara el proceso, así que un reciclaje del pool de IIS ya no reabre la ventana (probado: la misma firma reenviada después de reiniciar recibe 401). La tolerancia de reloj es de 60 s: **.70 y .161 deben estar sincronizados por NTP**. Si no lo están, toda ficha responde «rechazó la llamada». Riesgo residual: un solo proceso (sin granja de servidores).
- **Confirmar una regla de conversión** (pasar de `PROPUESTA` a `CONFIRMADA`) es hoy un cambio de configuración. Debe hacerlo TI como cambio controlado, con la aprobación escrita de Producción, porque cambia la cifra principal.
- **Guías sin facturar es una aproximación.** Se calcula como guías − facturado de guía − facturado de reserva − devuelto. Para que fuera exacto, apisapfaret tendría que marcar las guías emitidas sobre una factura de reserva.
