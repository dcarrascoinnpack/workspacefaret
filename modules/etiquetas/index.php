<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('etiquetas_sap');

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css?v=20261205">

<section class="hero admin-hero">
    <div>
        <h1>Etiquetas SAP</h1>
        <p>Busca un lote o un pre-ingreso de lotes y genera sus etiquetas con el mismo formato de SAP, listas para la Zebra. Solo lectura: nada se modifica en SAP.</p>
    </div>
</section>

<section class="section">
    <div class="panel admin-panel et-panel">
        <form id="etForm" class="et-buscador" autocomplete="off" novalidate>
            <div class="et-modos" role="radiogroup" aria-label="Tipo de búsqueda">
                <button type="button" class="et-modo is-activo" data-modo="lote" role="radio" aria-checked="true">
                    <i class="bi bi-upc-scan"></i> Lote
                </button>
                <button type="button" class="et-modo" data-modo="preingreso" role="radio" aria-checked="false">
                    <i class="bi bi-inboxes"></i> Pre-ingreso
                </button>
            </div>
            <div class="et-campo">
                <i class="bi bi-search" aria-hidden="true"></i>
                <input type="text" id="etValor" maxlength="36" autofocus spellcheck="false" autocapitalize="characters"
                       placeholder="Escanea o escribe el lote (ej.: S792010468)" aria-label="Lote o pre-ingreso">
                <button type="submit" class="admin-btn admin-btn-primary" id="etBuscar">
                    <i class="bi bi-arrow-right-circle"></i> Buscar
                </button>
            </div>
            <small class="et-ayuda" id="etAyuda">Detectamos el tipo al escribir: números cortos son pre-ingresos; puedes cambiarlo arriba.</small>
        </form>

        <div id="etAlerta" class="admin-alert hidden" role="alert"></div>

        <div id="etVacio" class="et-vacio">
            <i class="bi bi-qr-code-scan"></i>
            <strong>Aún no hay etiquetas</strong>
            <span>Escanea el QR de una etiqueta o escribe un lote o un pre-ingreso para empezar.</span>
        </div>

        <div id="etResultado" class="et-resultado" hidden>
            <div class="et-lista-col">
                <div class="et-barra">
                    <label class="et-check-todas">
                        <input type="checkbox" id="etTodas"> <span id="etConteo">0 seleccionadas</span>
                    </label>
                    <span class="pr-muted" id="etResumen"></span>
                </div>
                <div id="etLista" class="et-lista"></div>
            </div>

            <aside class="et-preview-col">
                <div class="et-preview-card">
                    <div class="et-preview-cabecera">
                        <strong>Vista previa</strong>
                        <span class="pr-muted" id="etPreviewLote"></span>
                    </div>
                    <div class="et-papel"><canvas id="etCanvas" aria-label="Vista previa de la etiqueta"></canvas></div>
                    <div class="et-tamano">
                        <label for="etTamano">Tamaño de impresión</label>
                        <select id="etTamano"></select>
                        <div class="et-medidas" id="etMedidas" hidden>
                            <label>Ancho (mm) <input type="number" id="etAncho" min="30" max="300" step="0.1"></label>
                            <label>Alto (mm) <input type="number" id="etAlto" min="30" max="400" step="0.1"></label>
                        </div>
                        <details class="et-ajuste" id="etAjuste">
                            <summary><i class="bi bi-sliders"></i> Ajuste de impresión (mm)</summary>
                            <div class="et-medidas et-medidas-3">
                                <label title="Margen izquierdo">Margen izq. <input type="number" id="etMi" min="0" max="40" step="0.5"></label>
                                <label title="Margen derecho">Margen der. <input type="number" id="etMd" min="0" max="40" step="0.5"></label>
                                <label>Desplazar <input type="number" id="etDx" min="-30" max="30" step="0.5" title="Positivo: a la derecha. Negativo: a la izquierda."></label>
                            </div>
                            <label class="et-check-marcas"><input type="checkbox" id="etMarcas"> Imprimir marcas de calibración (reglas en mm)</label>
                            <small class="pr-muted" id="etAjusteInfo"></small>
                            <button type="button" class="admin-btn admin-btn-secondary et-restablecer" id="etRestablecer">Restablecer</button>
                        </details>
                    </div>
                    <div class="et-acciones">
                        <button type="button" class="admin-btn admin-btn-primary" id="etImprimir" disabled>
                            <i class="bi bi-printer"></i> <span>Imprimir</span>
                        </button>
                        <button type="button" class="admin-btn admin-btn-secondary" id="etDescargar" disabled>
                            <i class="bi bi-file-earmark-pdf"></i> PDF
                        </button>
                    </div>
                    <small class="pr-muted et-nota" id="etEstado" aria-live="polite">El QR contiene solo el número de lote.</small>
                </div>
            </aside>
        </div>
    </div>
</section>

<div class="et-barra-movil" id="etBarraMovil" hidden>
    <span id="etConteoMovil">0 seleccionadas</span>
    <button type="button" class="admin-btn admin-btn-primary" id="etImprimirMovil"><i class="bi bi-printer"></i> Imprimir</button>
</div>

<script>
window.ETIQUETAS_CONFIG = { usuario: <?= json_encode((string) (currentUser()['nombre'] ?? ''), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?> };
</script>
<script src="/assets/vendor/qrcode-generator/qrcode.js?v=2.0.4"></script>
<script src="/assets/js/etiquetas/etiqueta-lote.js?v=20261205"></script>
<script src="/assets/js/etiquetas/etiquetas.js?v=20261205"></script>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
