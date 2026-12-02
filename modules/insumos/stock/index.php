<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('insumos');

$puedeGestionar = moduleAccessLevel('insumos') === 'gestionar';

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css">

<section class="hero admin-hero">
    <div>
        <h1>Control de stock de insumos</h1>
        <p>Stock preliminar de Workspace frente al stock oficial de SAP (lectura por la API corporativa). La conciliación es manual.</p>
    </div>
    <div class="admin-hero-actions">
        <a href="/modules/insumos/" class="admin-btn admin-btn-secondary">
            <i class="bi bi-clipboard-check"></i>
            Registro de consumos
        </a>
        <button type="button" class="admin-btn admin-btn-primary" id="btnBuscadorSap">
            <i class="bi bi-search"></i>
            Buscar en SAP<?= $puedeGestionar ? ' / agregar insumo' : '' ?>
        </button>
    </div>
</section>

<section class="section">
    <div class="panel admin-panel">
        <div id="alertaStock" class="admin-alert hidden"></div>

        <form class="admin-filters" id="filtrosStock" autocomplete="off">
            <div class="admin-filter-field">
                <label for="sEmpresa">Empresa</label>
                <select id="sEmpresa">
                    <option value="">Todas</option>
                    <option value="FARET">Faret</option>
                    <option value="INNPACK">Innpack</option>
                </select>
            </div>
            <div class="admin-filter-field">
                <label for="sGrupo">Grupo SAP</label>
                <select id="sGrupo">
                    <option value="">Todos</option>
                    <option value="INSUMOS">Insumos</option>
                    <option value="SEMIELABORADOS">Semielaborados</option>
                    <option value="TERMINADOS">Terminados</option>
                    <option value="PAPELES">Papeles</option>
                    <option value="OTRO">Otro</option>
                </select>
            </div>
            <div class="admin-filter-field">
                <label for="sFamilia">Familia</label>
                <select id="sFamilia"><option value="">Todas</option></select>
            </div>
            <div class="admin-filter-field">
                <label for="sTexto">Producto</label>
                <input type="search" id="sTexto" placeholder="Código o descripción" maxlength="100">
            </div>
            <div class="admin-filter-field">
                <label class="admin-filter-checkbox"><input type="checkbox" id="sInactivos"> Incluir inactivos</label>
            </div>
            <div class="admin-filter-field">
                <label>&nbsp;</label>
                <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-funnel"></i> Filtrar</button>
            </div>
        </form>

        <div class="admin-row-actions" style="margin:12px 0;justify-content:space-between;flex-wrap:wrap;">
            <span class="pr-muted" id="resumenStock"></span>
            <button type="button" class="admin-btn admin-btn-secondary" id="btnConsultarSap">
                <i class="bi bi-cloud-download"></i>
                Consultar stock SAP de la lista
            </button>
        </div>

        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Empresa</th>
                        <th>Insumo</th>
                        <th>Bodega</th>
                        <th style="text-align:right;" title="Stock base vigente + ajustes">Stock inicial</th>
                        <th style="text-align:right;" title="Consumos registrados que aún descuentan">Consumos</th>
                        <th style="text-align:right;">Stock preliminar</th>
                        <th style="text-align:right;">Stock SAP</th>
                        <th style="text-align:right;" title="SAP − consumos aún no registrados en SAP − preliminar">Diferencia</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody id="tbodyStock"></tbody>
            </table>
        </div>

        <p class="pr-muted" style="margin-top:12px;">
            Movimientos históricos de SAP: la API corporativa aún no los expone; se agregarán cuando exista una consulta segura.
        </p>
    </div>
</section>

<script>
window.INS_CONFIG = { gestionar: <?= $puedeGestionar ? 'true' : 'false' ?> };
</script>
<script src="/assets/js/insumos/insumos-comun.js?v=20261202"></script>
<script src="/assets/js/insumos/insumos-stock.js?v=20261202"></script>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
