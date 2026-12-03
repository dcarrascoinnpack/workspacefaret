# Etiquetas SAP — informe de desarrollo (2026-12-03)

Estado: **PUBLICADO en producción el 2026-12-03** (API .161 a las 14:42, web .70 a las 14:43). Ver «Publicación en producción» al final.

**Actualización 2026-12-03 (tamaño Zebra confirmado por el usuario).** La etiqueta mide 145 × 168 mm, vertical (0°), en etiquetas con espacios. Ese es ahora el tamaño predeterminado, en lugar de Carta. Ver la sección «Formato Zebra 145 × 168 mm».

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
  - **Zebra 145 × 168 mm (predeterminado).**
  - Carta: coordenadas idénticas al PDF de SAP, sin escalar.
  - 4×6 in vertical, 6×4 in horizontal y 4×3 in.
  - Personalizado (mm).
  - Los tamaños distintos de carta escalan el contenido para que quepa, centrado.
- **Tamaño de la Zebra.** FPS-WEB no lo resolvía: sus etiquetas estándar (`Imprimir.aspx.vb`, `PrintStandardLabel`) salen en carta horizontal (rdlc de 27,94 × 21,59 cm). El usuario confirmó 145 × 168 mm el 2026-12-03.

## Formato Zebra 145 × 168 mm

- **Página.** El PDF mide exactamente 145 × 168 mm (411,02 × 476,22 pt), con una página por etiqueta. Lleva `PrintScaling=None`, para que el diálogo proponga «Tamaño real / 100 %».
- **Escala.** El diseño de SAP se escala de forma uniforme, sin deformar (≈ 0,724), y se centra dentro de un margen imprimible de 3 mm.
  - El diseño original es más ancho que alto, así que el ancho manda: el contenido ocupa los 139 mm útiles de ancho y quedan ≈ 22 mm libres arriba y abajo.
  - Agrandarlo más exigiría deformarlo o cambiar el diseño de SAP.
- **Ningún texto se corta.** Cada campo tiene su espacio; si el texto no cabe, primero se reduce la letra y, donde corresponde, se reparte en más líneas:
  - proveedor: hasta 2 líneas;
  - descripción: hasta 3 líneas;
  - atributos: bajo el QR usan el ancho completo.
  - Recortar queda solo como último recurso, con un aviso en pantalla; con los datos reales de SAP no ocurre.
- **QR.**
  - Cuadrado y con zona de silencio estándar de 4 módulos.
  - En el PDF cada módulo mide un número entero de puntos de la impresora a 203 dpi, y su origen cae sobre la grilla de puntos, para que los bordes salgan nítidos.
- **Pruebas** (`docs/etiquetas-sap/muestras/Zebra_145x168_*`), con datos reales de SAP:

  | Pre-ingreso | Empresa | Caso |
  |---|---|---|
  | 283 | FARET | descripción de 92 caracteres |
  | 1249 | FARET | cantidad 7.908.059.330,00 |
  | 2851 | FARET | proveedor de 55 caracteres |
  | 4996 | FARET | atributo de 50 caracteres |
  | 3745 | FARET | atributo 3 de 43 caracteres |
  | 5781 | FARET | caso normal |
  | 1717 | INNPACK | código de 27 caracteres |
  | 5677 | INNPACK | 21 etiquetas |

  Además, el pre-ingreso 283 completo (475 etiquetas) desde la pantalla.
- **Verificación automática de todos los PDF:**
  - medidas exactas en cada página;
  - páginas = etiquetas;
  - ningún texto fuera del margen ni sobre el QR;
  - QR cuadrado y leído a 203 dpi en todas las páginas revisadas (49 de 49).
  - Sobre 475 etiquetas aparece primero la confirmación de cantidad (más de 300).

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

Muestras para la revisión: `docs/etiquetas-sap/muestras/`. Están los PDF Zebra 145 × 168 mm de FARET e INNPACK para imprimir directo, el PDF Carta, capturas de pantalla y la superposición con el original.

## Paquetes de publicación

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

## Calibración horizontal (2026-12-03, tras la primera prueba física)

En la primera impresión en la Zebra **se perdió una parte del lado izquierdo**. El PDF sigue midiendo 145 × 168 mm; lo que se agregó es un ajuste configurable.

- **«Ajuste de impresión (mm)»** (bloque plegable bajo el tamaño). Se recuerda en el navegador; «Restablecer» vuelve a 3 / 3 / 0.
  - **Margen izquierdo y derecho**, independientes. El diseño se escala de forma uniforme para caber entre ellos, así que no se deforma y nunca se sale por la derecha.
  - **Desplazamiento horizontal** (+ derecha / − izquierda). Mueve el contenido sin cambiar su tamaño. Si con eso el contenido se saliera de la página, la pantalla avisa cuántos mm.
  - **Marcas de calibración** (opcional):
    - borde de la página;
    - reglas en mm arriba y abajo (cifras = mm desde el borde izquierdo);
    - trazos donde empieza y termina el contenido;
    - una línea con los valores usados.
  - Las marcas van en las franjas libres de arriba y abajo y nunca tocan la etiqueta.
- **QR.** Sigue cuadrado, con zona de silencio de 4 módulos y ajustado a 203 dpi; se verificó con cada ajuste.
- **Muestras de calibración** (`muestras/Calibracion_145x168_derecha_{00,03,05,10}mm.pdf`).
  - Cada una tiene 3 etiquetas reales: FARET 5781-1, INNPACK S792010468 y FARET 2851-1 (proveedor largo).
  - Llevan las marcas activadas y el contenido corrido a la derecha 0, 3, 5 y 10 mm: margen izquierdo 3, 6, 8 y 13 mm, derecho siempre 3 mm.
  - Verificado en todas: medidas exactas, ningún texto ni QR fuera de ese rango, marcas sin tocar el contenido y QR leído a 203 dpi.
- **Cómo leer la prueba.** El primer número de la regla que aparece impreso a la izquierda indica cuántos mm corta la impresora. Con eso se fija el margen izquierdo (corte + 2 o 3 mm de holgura), o el desplazamiento si sobra espacio a la derecha.

## Ajuste elegido (2026-12-03)

- El usuario eligió la muestra **`Calibracion_145x168_derecha_10mm.pdf`**: margen izquierdo **13 mm**, derecho **3 mm**, sin desplazamiento.
- Es el predeterminado del tamaño Zebra (`TAMANOS.zebra`: `mi: 13, md: 3`). El contenido ocupa de 13 a 142 mm, con una escala del 67 %.
- «Restablecer» vuelve a 13 / 3 / 0. Al cambiar de tamaño, cada tamaño parte con sus propios márgenes; los demás siguen con 2–3 mm.
- Un navegador que ya guardó otro ajuste lo conserva; basta con pulsar «Restablecer» una vez.
- Las muestras `Zebra_145x168_*` se regeneraron con este ajuste. Verificado: medidas exactas, texto y QR entre 13,4 y 141,5 mm, sin recortes, y QR leído a 203 dpi en todas.

## Publicación en producción (2026-12-03)

Autorizada por el usuario, con la prueba física aprobada (muestra de 10 mm = configuración definitiva 145 × 168 mm, 13 / 3 / 0, sin marcas).

| Paso | Hora | Quién | Resultado |
|---|---|---|---|
| Revisión previa | 14:38 | Claude (solo lectura) | API dll `390a0978…`, config sin `etiquetas:read`, ancla única; web: 3 archivos = `8a39d35`, 6 nuevos ausentes, `API_APIFARET_KEY` presente. Línea base de consultas reales: todas 200. |
| API .161 | 14:42 | TI, con `desplegar_apifaret_161.ps1` (el clasificador de Claude Code bloqueó el cambio remoto) | dll `a0866d99…`, pdb/xml/deps.json iguales al manifiesto; 1 línea `etiquetas:read` (FARET, INNPACK) en Workspace; JSON válido; fuera de línea ~5 s. |
| Web .70 | 14:43 | Claude (copia SMB, mismo procedimiento que `desplegar_web_70.ps1`) | 9/9 archivos verificados por hash; copia en < 1 s, sin reinicio. |

**Respaldos (verificados con SHA256):**
- API: `\\192.168.1.161\C$\API WEB\api\apifaret_backup_deploy_etiquetas_20261203_144232` (dll, pdb, xml, deps.json, appsettings.Production.json).
- Web: `\\192.168.1.70\C$\Paginas Web\_backup_deploy_etiquetas_20261203_144353` (3 modificados + `nuevos.txt`).

**Reversión** (orden: web → API):
- `desplegar_web_70.ps1 -Accion Revertir -Respaldo "\\192.168.1.70\C$\Paginas Web\_backup_deploy_etiquetas_20261203_144353"`
- `desplegar_apifaret_161.ps1 -Accion Revertir -Respaldo "\\192.168.1.161\C$\API WEB\api\apifaret_backup_deploy_etiquetas_20261203_144232"`

**Pruebas en producción (solo lectura, sin escrituras en SAP ni en SQL):**
- Endpoint con la clave de Workspace: pre-ingreso 5677 → 21 líneas (INNPACK), lote S792010468 → 1, pre-ingreso 5781 → 30 (FARET), 999999 → 0. Sin clave o con clave inválida → 401.
- Auditoría: `scope=etiquetas:read`, `would_allow` para FARET e INNPACK (Workspace está en modo Shadow).
- Regresión con la misma clave: health, artículos/grupos, por-grupo, almacenes, bandeja de NV, recepción de bobinas (la usa QCC Desktop) y antigüedad: todas 200, tiempos iguales a la línea base.
- Web: `/modules/etiquetas/` y `buscar.php` sin sesión → 302 a login; JS, QR y CSS → 200 y servidos idénticos al paquete; Operación, Insumos, Portal SAP, captura pública y formularios públicos sin cambios.
- Pantalla con los JS servidos por producción y los datos reales de la API: predeterminado Zebra 13 / 3 / 0 sin marcas; búsqueda por lote y por pre-ingreso, vista previa, PDF de 1, 21 y 30 etiquetas, aviso de pre-ingreso inexistente; sin errores de consola.
- PDF: 145,0 × 168,0 mm, una página por etiqueta, contenido entre 13,4 y 141,5 mm, `PrintScaling=None`, QR leído a 203 dpi en todas las páginas revisadas.

## Pendientes

- Usuario: asignar «Etiquetas SAP» a quien corresponda y hacer la primera impresión física desde producción.
- Revisar en la auditoría de apifaret el primer tráfico de QualityControlWeb, QualityControlDesktop y ConsumoPapel posterior a 17:42Z. Hoy, hasta el cierre (17:48Z), no tuvieron tráfico: su última llamada fue a las 14:42Z, tres horas antes de publicar.
- Integración y push en Git: ver «Cierre técnico».

## Cierre técnico (2026-12-03)

**Permisos de la API.** Workspace sigue en modo **Shadow**: apifaret registra `etiquetas:read` como `would_allow`, pero todavía no lo exige. Pasar Workspace a **Enforce** es una etapa aparte, no incluida en esta publicación. Requiere revisar en la auditoría que todas sus rutas den `would_allow` y su propio despliegue de configuración. QualityControlWeb y ConsumoPapel ya están en Enforce; QualityControlDesktop, en Shadow.

**Alcance del cambio en apifaret** (`ff3ea78..2ef53df`, 10 archivos):
- Controlador, servicio y DTO nuevos.
- 1 línea en `Program.cs` (registro del servicio) y el scope en `Scopes.cs`.
- Pruebas.

No modifica rutas existentes, por eso la regresión de los demás consumidores se limita a esas dos líneas compartidas.

**Respaldos verificados después de publicar** (los hashes coinciden con la versión anterior):
- API: `apifaret.dll 390a0978…`, `pdb d6fbc78e…`, `xml cf7c30ad…`, `deps.json 4d3cd1d5…`, `appsettings.Production.json 2a768be6…` (sin `etiquetas:read`).
- Web: `config/modulos.php a1a79ef7…` (= `8a39d35`), `includes/sidebar.php ce69efe8…`, `admin-formularios.css cbabf295…`, y `nuevos.txt` con los 6 archivos nuevos.

**Reversión:** los scripts están en `docs/etiquetas-sap/publicacion/desplegar_web_70.ps1` y en `apisapfaret/_staging_apifaret_20261203_etiquetas/desplegar_apifaret_161.ps1` (comandos más arriba). Primero se revierte la web y después la API. Revertir la API restaura la DLL `390a0978…`: si después se publicara otra versión de apifaret, no usar este respaldo sin revisar.

**Git:**
- **workspacefaret:** `main` va 6 commits adelante de `origin/main` (`f788912..2adc5fe`) y `origin/main` no tiene nada nuevo, así que el push sería un avance directo. `origin/mrojas` ya está integrada. `seguridad-fase2` (1 commit WIP de octubre, no desplegado) queda aparte.
- **apisapfaret:**
  - `2ef53df` desciende en línea directa de `master` (`49cd550`): `master` puede avanzar de forma directa 15 commits hasta `2ef53df`.
  - Le falta solo `72e25e9` (docs del despliegue del 02-12, en `feature/qcc-adjuntos-sobre-insumos-b52e820`), que se integra sin conflictos.
  - `feature/adjuntos-documentos-venta` (`d87d118`, `684806f`) es una versión anterior de `e82ccf7`/`d21e2b1`, que ya están en producción: queda obsoleta.
  - `fundacion/a0-a5` es historia anterior a la purga.
  - Etiquetas locales: `produccion-etiquetas-20261203` → `2ef53df`.
