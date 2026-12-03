<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('insumos');

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css">

<section class="hero admin-hero">
    <div>
        <h1>Control de stock de insumos</h1>
        <p>Stock actual de SAP (lectura por la API corporativa) junto a los consumos registrados en Workspace. SAP es el stock oficial: aquí nada se escribe en SAP.</p>
    </div>
    <div class="admin-hero-actions">
        <a href="/modules/insumos/" class="admin-btn admin-btn-secondary">
            <i class="bi bi-clipboard-check"></i>
            Registro de consumos
        </a>
    </div>
</section>

<section class="section">
    <div class="panel admin-panel">
        <div id="alertaStock" class="admin-alert hidden"></div>

        <form class="admin-filters" id="filtrosStock" autocomplete="off">
            <div class="admin-filter-field">
                <label for="sEmpresa">Empresa</label>
                <select id="sEmpresa">
                    <option value="FARET">Faret</option>
                    <option value="INNPACK">Innpack</option>
                </select>
            </div>
            <div class="admin-filter-field">
                <label for="sGrupo">Grupo SAP</label>
                <select id="sGrupo"><option value="">Cargando…</option></select>
            </div>
            <div class="admin-filter-field">
                <label for="sTexto">Código o descripción</label>
                <input type="search" id="sTexto" placeholder="Opcional, mín. 3 caracteres" maxlength="60">
            </div>
            <div class="admin-filter-field">
                <label class="admin-filter-checkbox"><input type="checkbox" id="sConStock"> Solo con stock</label>
            </div>
            <div class="admin-filter-field">
                <label>&nbsp;</label>
                <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-list-ul"></i> Listar</button>
            </div>
        </form>

        <div class="admin-row-actions" style="margin:12px 0;justify-content:space-between;flex-wrap:wrap;">
            <span class="pr-muted" id="resumenStock">Elige empresa y grupo, y presiona Listar.</span>
            <div class="admin-row-actions" id="exportarInsumos" data-vista="stock" data-usuario="<?= htmlspecialchars((string) (currentUser()['nombre'] ?? '')) ?>" style="gap:8px;flex-wrap:wrap;">
                <span class="pr-muted" id="estadoExportar" aria-live="polite"></span>
                <button type="button" class="admin-btn admin-btn-secondary" data-exportar="xlsx" title="Exporta todos los artículos del grupo con los filtros del formulario">
                    <i class="bi bi-file-earmark-excel"></i>
                    Excel
                </button>
                <button type="button" class="admin-btn admin-btn-secondary" data-exportar="pdf" title="Informe PDF de todos los artículos del grupo con los filtros del formulario">
                    <i class="bi bi-file-earmark-pdf"></i>
                    PDF
                </button>
                <button type="button" class="admin-btn admin-btn-secondary" id="btnActualizar" disabled>
                    <i class="bi bi-arrow-clockwise"></i>
                    Actualizar stock SAP
                </button>
            </div>
        </div>

        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Código</th>
                        <th>Descripción</th>
                        <th>Grupo</th>
                        <th>Unidad</th>
                        <th>Bodega</th>
                        <th style="text-align:right;" title="Stock actual en SAP (en bodega)">Stock SAP</th>
                        <th style="text-align:right;" title="Consumos aprobados en Workspace que siguen vigentes">Consumos registrados</th>
                        <th style="text-align:right;" title="De esos consumos, los que aún no se marcan como contabilizados en SAP">Pendientes en SAP</th>
                        <th style="text-align:right;" title="Stock SAP − consumos pendientes en SAP">Stock preliminar</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody id="tbodyStock"></tbody>
            </table>
        </div>

        <div class="admin-row-actions" style="margin-top:12px;justify-content:flex-end;gap:8px;" id="paginador" hidden>
            <button type="button" class="admin-btn admin-btn-secondary" id="btnAnterior"><i class="bi bi-chevron-left"></i> Anterior</button>
            <span class="pr-muted" id="txtPagina"></span>
            <button type="button" class="admin-btn admin-btn-secondary" id="btnSiguiente">Siguiente <i class="bi bi-chevron-right"></i></button>
        </div>

        <p class="pr-muted" style="margin-top:12px;">
            Stock preliminar = stock SAP − consumos registrados que aún no están contabilizados en SAP. Los consumos marcados
            «En SAP» en el Registro de consumos ya están descontados por SAP y no se restan de nuevo. Las capturas por aprobar
            todavía no descuentan. Solo se listan artículos inventariables, vigentes y no bloqueados del grupo.
        </p>
    </div>
</section>

<script src="/assets/js/insumos/insumos-comun.js?v=20261202"></script>
<script src="/assets/js/insumos/insumos-stock.js?v=20261202b"></script>
<script src="/assets/js/insumos/insumos-exportar.js?v=20261203"></script>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
