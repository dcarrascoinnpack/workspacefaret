# Control de Insumos — FASE 4 (corrección funcional) — 2026-12-02

## Qué se corrigió

1. **Control de stock desde SAP.** Se acabó el alta manual de insumos y el stock inicial manual.
   - Empresa (FARET/INNPACK) + grupo real de SAP + Listar: 20 artículos por página, filtrados y paginados en apifaret (Service Layer, solo lectura).
   - Opcionalmente, búsqueda por código/descripción y "solo con stock".
   - Columnas: código, descripción, grupo, unidad, bodega, stock SAP, consumos registrados, pendientes en SAP y stock preliminar; también capturas por aprobar y último consumo.
   - Muestra fecha y hora de la consulta y tiene un botón "Actualizar stock SAP".
   - **Stock preliminar = stock SAP − consumos registrados aún no marcados "En SAP"** (estado REGISTRADA, sin conciliar y `contabilizada_sap = 0`), por bodega. Lo ya contabilizado en SAP no se descuenta dos veces. Las capturas por aprobar no descuentan.
   - No necesita base inicial: no se escribe nada y no se tocan conciliaciones ni bases existentes.
2. **Buscador del formulario público.**
   - Causa: el formulario solo listaba insumos dados de alta en `ins_insumos`, y la tabla estaba vacía.
   - Ahora busca directo en SAP con `captura/catalogo.php`: mínimo 3 caracteres, debounce de 400 ms, máximo 20 resultados, caché de 10 min, límite de 120 búsquedas/min por IP, sin pliegos ni artículos no vigentes, y solo código, descripción y unidad.
   - Al enviar, la referencia local del insumo se registra sola (`POST insumos/referencia`, firmado, get-or-create, con los datos tomados de SAP y no del navegador).
   - Si un insumo está deshabilitado en Workspace, se rechaza con mensaje.
   - Se mantienen el mismo enlace y el mismo QR.

## Componentes y despliegue (en este orden)

| Componente | Cambio | Respaldo | Rollback |
|---|---|---|---|
| apifaret (.161) | commit `b52e820` (rama `feature/insumos-catalogo-sobre-83acf5a`, sobre producción `83acf5a`). Rutas nuevas aditivas: `GET api/articulos/grupos`, `GET api/articulos/por-grupo`. Se cambiaron dll/pdb/xml/deps.json (dll `2a838be161fbfcd3`). | `\\192.168.1.161\C$\API WEB\api\apifaret_backup_deploy_insumos_20261202_155616` | `apisapfaret\_staging_apifaret_deploy_insumos\desplegar_apifaret_161.ps1 -Accion Revertir -Respaldo <carpeta>` |
| Formularios.Api (.161) | `GET insumos/insumos/resumen`, `POST insumos/insumos/referencia` (ambas firmadas). Sin SQL nuevo. Se cambiaron dll/pdb (dll `cd20df2798c6`). | `\\192.168.1.161\C$\API WEB\api\_backup_deploy_insumos_f4_20261202_155736` | `Formularios.Api\deploy-control-insumos-f4\desplegar_api_161.ps1 -Accion Revertir -Respaldo <carpeta>` |
| Web (.70) | 6 archivos modificados + 2 nuevos (`_firma.php`, `captura/catalogo.php`). | `\\192.168.1.70\C$\Paginas Web\_backup_deploy_insumos_f4_20261202_155901` | `docs\control-insumos\publicacion-f4\desplegar_web_70.ps1 -Accion Revertir -Respaldo <carpeta>` |

Para revertir todo, el orden es web → Formularios.Api → apifaret. La web FASE 4 sin las rutas nuevas responde con error en Control de stock y en el buscador.

## Pruebas

- **Local, de punta a punta** (LocalDB con scripts 02/03 + API local + apifaret local contra SAP real):
  - Grupos: FARET 13, INNPACK 6.
  - Paginación, "con stock" y texto, en FARET e INNPACK.
  - Búsqueda pública con caché y error 429.
  - Pliegos excluidos.
  - Referencia idempotente.
  - Captura → aprobación → stock preliminar 2232 − 12,5 = 2219,5. Al marcarla "En SAP" vuelve a 2232, sin doble descuento.
  - SAP caído → 502 con mensaje claro.
  - Permisos: sin sesión 401, sin módulo 403.
  - Interfaz revisada con Playwright: escritorio y móvil a 390 px, sin errores de consola.
- **Producción (sin crear datos):**
  - apifaret: health 200; regresión de artículos, almacenes, clientes, búsqueda, traslados, antigüedad y PHARPACK, todo 200; grupos FARET 13 / INNPACK 6; `por-grupo` 20 filas.
  - Formularios.Api: rutas públicas y protegidas como se esperaba; rutas nuevas 401 sin firma.
  - Web: 12/12 pruebas HTTP OK.
  - Búsqueda pública FARET "adhesivo" e INNPACK "barniz": 20 resultados, solo código/descripción/unidad. Sin coincidencias → lista vacía.
  - `data/insumos_publico/` no es accesible por HTTP (404).

## Pendiente del usuario

- Validar Control de stock con una sesión real.
- Hacer la primera captura real desde el QR. Esa captura crea la referencia del insumo; es el comportamiento esperado.
