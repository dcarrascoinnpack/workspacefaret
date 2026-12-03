<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('insumos');

$puedeGestionar = moduleAccessLevel('insumos') === 'gestionar';
$esquema = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$urlFormulario = $esquema . '://' . ($_SERVER['HTTP_HOST'] ?? 'workspace.faret.cl') . '/modules/insumos/captura/';

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css">

<section class="hero admin-hero">
    <div>
        <h1>Control de Insumos</h1>
        <p>Consumos informados desde planta, aprobación y registro. SAP sigue siendo el stock oficial: aquí no se crean documentos SAP.</p>
    </div>
    <div class="admin-hero-actions">
        <a href="/modules/insumos/stock/" class="admin-btn admin-btn-secondary">
            <i class="bi bi-boxes"></i>
            Control de stock
        </a>
        <button type="button" class="admin-btn admin-btn-secondary" id="btnEnlaceQr" data-url="<?= htmlspecialchars($urlFormulario) ?>">
            <i class="bi bi-qr-code"></i>
            Enlace del formulario
        </button>
        <?php if ($puedeGestionar): ?>
            <button type="button" class="admin-btn admin-btn-primary" id="btnNuevoConsumo">
                <i class="bi bi-plus-lg"></i>
                Registrar consumo
            </button>
        <?php endif; ?>
    </div>
</section>

<section class="section">
    <div class="panel admin-panel">
        <div class="admin-tabs" role="tablist">
            <button type="button" class="admin-tab is-active" data-tab="capturas">
                Capturas de planta <span class="badge badge-warning" id="cuentaPendientes" style="display:none;"></span>
            </button>
            <button type="button" class="admin-tab" data-tab="salidas">Consumos registrados</button>
        </div>

        <div id="alertaConsumos" class="admin-alert hidden"></div>

        <form class="admin-filters" id="filtrosConsumos" autocomplete="off" style="margin-top:16px;">
            <div class="admin-filter-field">
                <label for="fEmpresa">Empresa</label>
                <select id="fEmpresa">
                    <option value="">Todas</option>
                    <option value="FARET">Faret</option>
                    <option value="INNPACK">Innpack</option>
                </select>
            </div>
            <div class="admin-filter-field">
                <label for="fTexto">Producto u operador</label>
                <input type="search" id="fTexto" placeholder="Código, descripción, operador, folio o NP" maxlength="100">
            </div>
            <div class="admin-filter-field">
                <label for="fNp">NP</label>
                <input type="text" id="fNp" inputmode="numeric" pattern="[0-9]*" maxlength="10" placeholder="Exacta" autocomplete="off">
            </div>
            <div class="admin-filter-field">
                <label for="fDesde">Desde</label>
                <input type="date" id="fDesde">
            </div>
            <div class="admin-filter-field">
                <label for="fHasta">Hasta</label>
                <input type="date" id="fHasta">
            </div>
            <div class="admin-filter-field">
                <label for="fEstado">Estado</label>
                <select id="fEstado"></select>
            </div>
            <div class="admin-filter-field">
                <label>&nbsp;</label>
                <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-search"></i> Filtrar</button>
            </div>
        </form>

        <div class="admin-row-actions" id="exportarInsumos" data-vista="consumos" data-usuario="<?= htmlspecialchars((string) (currentUser()['nombre'] ?? '')) ?>" style="margin-top:12px;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
            <span class="pr-muted" id="estadoExportar" aria-live="polite"></span>
            <button type="button" class="admin-btn admin-btn-secondary" data-exportar="xlsx" title="Exporta la pestaña activa con los filtros del formulario (todas las páginas)">
                <i class="bi bi-file-earmark-excel"></i>
                Excel
            </button>
            <button type="button" class="admin-btn admin-btn-secondary" data-exportar="pdf" title="Informe PDF de la pestaña activa con los filtros del formulario (todas las páginas)">
                <i class="bi bi-file-earmark-pdf"></i>
                PDF
            </button>
        </div>

        <div class="admin-table-wrap" style="margin-top:16px;">
            <table class="admin-table">
                <thead id="theadConsumos"></thead>
                <tbody id="tbodyConsumos"></tbody>
            </table>
        </div>

        <div class="admin-pagination" id="paginacionConsumos"></div>
    </div>
</section>

<script>
window.INS_CONFIG = { gestionar: <?= $puedeGestionar ? 'true' : 'false' ?> };
</script>
<script src="/assets/js/insumos/insumos-comun.js?v=20261203"></script>
<script src="/assets/js/insumos/insumos-consumos.js?v=20261203"></script>
<script src="/assets/js/insumos/insumos-exportar.js?v=20261203b"></script>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
