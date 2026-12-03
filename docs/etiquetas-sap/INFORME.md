# Etiquetas SAP — informe de desarrollo (2026-12-03)

Estado: **desarrollado, probado y listo para publicar. NO publicado.** Falta que el usuario revise el resultado visual, pruebe la impresión en la Zebra y confirme el tamaño.

## Qué hace

Módulo `modules/etiquetas/` (clave `etiquetas_sap`). Busca un **lote** o un **pre-ingreso de lotes** de SAP y genera las etiquetas con el formato de la "Etiqueta Lote" de SAP Compras (`docs/Etiqueta Lote.pdf`).

- **Búsqueda.** Un campo con detección automática: hasta 7 dígitos = pre-ingreso, lo demás = lote. Se puede forzar con el selector.
  - Enter busca, así que funciona con lector de QR o código de barras.
  - Ya hay 849 lotes de solo dígitos, todos de 14 dígitos, así que no se confunden con un pre-ingreso.
- **Resultado.** La lista se agrupa por pre-ingreso, con empresa, OC, proveedor y fecha.
  - Se pueden marcar todas, todo un pre-ingreso o etiquetas sueltas.
  - Al lado aparece la vista previa de la etiqueta enfocada.
- **Impresión.** Genera un PDF con jsPDF (ya vendorizado), una página por etiqueta. "Imprimir" abre el PDF con el diálogo de impresión; "PDF" lo descarga.
- **Contenido de la etiqueta:**
  - El QR contiene **solo el número de lote**.
  - Prefijo `FA-OC` / `IN-OC` según la empresa del pre-ingreso.
  - Cantidad original del pre-ingreso (`U_Cantidad`), formato `1.199,00`.
  - Unidad en mayúsculas.
  - Fecha `dd/mm/aaaa`.
- **Tamaño configurable.** Se recuerda en el navegador:
  - Carta (predeterminado): coordenadas idénticas al PDF de SAP, sin escalar.
  - 4×6 in vertical, 6×4 in horizontal y 4×3 in.
  - Personalizado (mm).
  - Los tamaños distintos de carta escalan el contenido para que quepa, centrado.
- **Tamaño de la Zebra.** FPS-WEB no lo resuelve: sus etiquetas estándar (`Imprimir.aspx.vb`, `PrintStandardLabel`) salen en carta horizontal (rdlc de 27,94 × 21,59 cm). Por eso el tamaño queda configurable y **se debe confirmar con el usuario antes de publicar**.

## Arquitectura

```
Navegador ──> modules/etiquetas/buscar.php ──(X-Api-Key, solo servidor)──> apifaret GET api/etiquetas/pre-ingreso ──> SAP Service Layer (GET)
```

- **Solo lectura de SAP.** Nada se escribe en SAP ni en Workspace: no hay tablas ni auditoría propia. La auditoría es la de apifaret, que registra cada llamada.
- **`buscar.php`** se apoya en el login y en `requireModuleAccess('etiquetas_sap')`.
  - Valida la entrada con las mismas reglas que apifaret.
  - La clave se queda en `ApiFaretClient`.
  - Devuelve solo los 15 campos que imprime la etiqueta, con `Cache-Control: no-store`.
- **Mínimo privilegio en apifaret.** Hay un scope nuevo `etiquetas:read`.
  - Al publicar se agrega solo al consumidor Workspace, limitado a FARET e INNPACK.
  - Producción está en modo Shadow: si faltara el permiso, apifaret solo registraría `would_deny`.
- **QR.** Usa `qrcode-generator` 2.0.4 (MIT) local en `assets/vendor/qrcode-generator/`, sin CDN, con corrección de errores nivel M.
  - Se dibuja como vector: tiras horizontales de módulos, con 0,2 pt de solape para que no queden costuras.
- **Una sola rutina de dibujo** (`assets/js/etiquetas/etiqueta-lote.js`) sirve para la vista previa (canvas) y para el PDF, así ambos coinciden.
- **Estilos.** CSS `.et-*` al final de `admin-formularios.css`, con tokens del tema más sus overrides `[data-theme="light"]`.

## Pruebas realizadas

| Prueba | Resultado |
|---|---|
| Service Layer real (solo lectura): prelote 5677, lote S792010468, lote repetido CA5J24260064, inexistentes, prelote 1 (1.687 líneas) | OK (0,1–0,9 s) |
| apifaret: suite completa | 827 OK / 0 fallas / 38 omitidas |
| `buscar.php` real contra apifaret local + SAP real: lote, prelote, repetido, inexistente, 1.687 líneas, 3 entradas inválidas | OK; entradas inválidas → 400 sin llamar a la API |
| `buscar.php` sin el módulo asignado (rol logística) | "Acceso no autorizado" |
| UI (Playwright): búsqueda, detección automática y manual, selección por grupo e individual, imprimir (popup con el PDF), descargar, errores, lote no encontrado | OK, sin errores JS |
| Clave o host de apifaret visibles en el navegador | No aparecen |
| Escritorio y móvil, tema claro y oscuro | OK. El desborde horizontal de ~160 px en móvil es el mismo de las demás páginas (layout), no de este módulo |
| Comparación con el PDF de SAP (superposición, `muestras/comparacion_carta_vs_SAP.png`) | Mismas posiciones, tamaños y fuente. Diferencias esperadas: `IN-OC` (antes `FA-OC`) y el patrón del QR, que decodifica igual |
| QR leído a 203 dpi (resolución Zebra) en carta, 4×6 y 6×4 | `S792010468` en los 3 |
| Campos frente a FPS-WEB | Mismos datos del UDO. FPS usa el stock actual (OBBQ) si existe; aquí se usa la cantidad original del pre-ingreso, por decisión del usuario |

Muestras para la revisión: `docs/etiquetas-sap/muestras/` (PDF en 3 tamaños, capturas de pantalla y superposición).

## Publicación (NO ejecutada; requiere autorización expresa)

**Orden: primero la API, después la web.** Si se publica solo la web, el módulo existe pero la búsqueda muestra un error.

1. **API (.161)**: `C:\Users\dcarrasco\Desktop\Proyectos\apisapfaret\_staging_apifaret_20261203_etiquetas\desplegar_apifaret_161.ps1`.
   - Correr `-Accion Revisar` y después `-Accion Desplegar`.
   - Respalda `apifaret.dll/.pdb/.xml/.deps.json` y `appsettings.Production.json` en `apifaret_backup_deploy_etiquetas_<fecha>`.
   - Inserta una línea de permiso en la config del servidor y valida el JSON.
   - Reemplaza los 4 binarios con `app_offline.htm` (~20 s, solo apifaret).
   - Verifica los hashes y prueba `health`. Si algo falla, revierte solo.
   - Base esperada: dll `390a09782bed0258`.
2. **Web (.70)**: `docs/etiquetas-sap/publicacion/desplegar_web_70.ps1`.
   - Correr `Revisar` y después `Desplegar`.
   - Son 9 archivos: 3 modificados (`config/modulos.php`, `includes/sidebar.php`, `admin-formularios.css`) y 6 nuevos.
   - La base es el commit `8a39d35`, verificado igual a producción el 2026-12-03.
   - Respaldo en `_backup_deploy_etiquetas_<fecha>`.
   - Pruebas HTTPS sin sesión.
3. **Accesos.** `admin_ti` asigna "Etiquetas SAP" a los usuarios que correspondan. Hasta entonces, solo `admin_ti` ve el módulo.
4. **Prueba en producción.** Buscar `S792010468` y el pre-ingreso `5677`, imprimir una etiqueta en la Zebra y comparar con la de SAP.

**Reversión (orden inverso):**
- Web: `desplegar_web_70.ps1 -Accion Revertir -Respaldo <carpeta>`. Restaura los 3 archivos y quita los 6 nuevos.
- API: `desplegar_apifaret_161.ps1 -Accion Revertir -Respaldo <carpeta>`. Restaura los binarios y la config.

## Pendiente del usuario antes de publicar

- Revisar el resultado visual (pantalla y muestras).
- Hacer una prueba de impresión en la Zebra.
- **Confirmar el tamaño de etiqueta.** Si la Zebra usa un rollo fijo (por ejemplo 4×6), se puede dejar como predeterminado antes de publicar.
