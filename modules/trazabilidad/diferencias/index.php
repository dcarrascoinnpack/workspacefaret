<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('trazabilidad_central');
require_once dirname(__DIR__) . '/_api.php';
require_once dirname(__DIR__) . '/_ui.php';

// Trazabilidad Central, fase 3: panel de diferencias, excepciones y alertas. Solo lectura y solo visual (sin correos ni
// notificaciones). Formularios.Api lo calcula con las NV guardadas y los pallets de la temporada, con el mismo motor de la ficha.
const TC_POR_PAGINA = 50;
const TC_GRUPOS = ['Sobre-despacho', 'Sobrante', 'Cantidad', 'Artículo', 'Intercompañía', 'Conversión', 'Documento', 'SAP', 'Paletizado'];
// Gravedad y clase se excluyen entre si en los chips: la gravedad no aplica a «falta un dato».
$textoValido = static fn(string $v): bool => (bool) preg_match("/^[\p{L}\p{N} .,_\/&()#'+-]{1,60}\$/u", $v);
$fechaValida = static fn(string $v): bool => (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) && checkdate((int) substr($v, 5, 2), (int) substr($v, 8, 2), (int) substr($v, 0, 4));

// Filtros: lo que no es valido se descarta (y se avisa) en vez de enviarse a la API.
$filtros = [];
$avisos = [];
$entrada = static fn(string $k): string => trim((string) ($_GET[$k] ?? ''));
$listas = [
    'empresa' => ['FARET', 'INNPACK'], 'estado' => ['abierta', 'cerrada'], 'gravedad' => ['Alta', 'Media', 'Baja'],
    'clase' => array_keys(TC_CLASES), 'confianza' => ['Alta', 'Media', 'Baja', 'No disponible'], 'grupo' => TC_GRUPOS, 'resueltas' => ['1'],
];
foreach ($listas as $k => $permitidos) {
    $v = $entrada($k);
    if ($v !== '' && !in_array($v, $permitidos, true)) { $avisos[] = 'Se ignoró un filtro no válido.'; $v = ''; }
    $filtros[$k] = $v;
}
foreach (['desde', 'hasta'] as $k) {
    $v = $entrada($k);
    if ($v !== '' && !$fechaValida($v)) { $avisos[] = 'Fecha no válida: usa el calendario.'; $v = ''; }
    $filtros[$k] = $v;
}
foreach (['planta', 'cliente', 'articulo'] as $k) {
    $v = mb_substr($entrada($k), 0, 60);
    if ($v !== '' && !$textoValido($v)) { $avisos[] = "Usa solo letras, números, espacio y . , - _ / & ( ) # ' + en la búsqueda."; $v = ''; }
    $filtros[$k] = $v;
}
if ($filtros['desde'] !== '' && $filtros['hasta'] !== '' && $filtros['desde'] > $filtros['hasta']) {
    $avisos[] = 'La fecha "desde" era posterior a "hasta": se intercambiaron.';
    [$filtros['desde'], $filtros['hasta']] = [$filtros['hasta'], $filtros['desde']];
}
$pagina = max(1, (int) ($_GET['pagina'] ?? 1));

$usuario = (string) (currentUser()['username'] ?? '');
session_write_close();
// El tipo (grupo) se filtra aqui: la API entrega todas las diferencias de las NV filtradas.
$r = tcDiferencias(array_diff_key($filtros, ['grupo' => true]), $usuario);
$p = $r['datos'];
$error = $r['error'];

$todas = $p['alertas'] ?? [];
$alertas = $filtros['grupo'] === '' ? $todas : array_values(array_filter($todas, static fn($a) => $a['grupo'] === $filtros['grupo']));
$resueltas = $filtros['grupo'] === '' ? ($p['resueltas'] ?? []) : array_values(array_filter($p['resueltas'] ?? [], static fn($a) => $a['grupo'] === $filtros['grupo']));
$total = count($alertas);
$paginas = max(1, (int) ceil($total / TC_POR_PAGINA));
$pagina = min($pagina, $paginas);
$visibles = array_slice($alertas, ($pagina - 1) * TC_POR_PAGINA, TC_POR_PAGINA);
$filtrosActivos = array_filter($filtros, static fn($v) => $v !== '');
$cuenta = static fn(array $l, string $campo): array => array_count_values(array_column($l, $campo));
$porGravedad = $cuenta(array_filter($todas, static fn($a) => $a['clase'] !== 'FUENTE'), 'gravedad');
$porClase = $cuenta($todas, 'clase');
$porGrupo = $cuenta($todas, 'grupo');

function tcUrl(array $filtros, array $cambios = []): string
{
    return '?' . tcE(http_build_query(array_filter(array_merge($filtros, $cambios), static fn($v) => $v !== '' && $v !== null)));
}
function tcFilaAlerta(array $a, bool $resuelta = false): string
{
    $nv = $a['docNum'] === null ? '<span class="pr-muted">General</span>'
        : '<span class="tc-empresa">' . tcE($a['empresa']) . '</span> ' . tcEnlaceNv((string) $a['empresa'], (int) $a['docNum'], (bool) $a['ficha']);
    $quien = array_filter([$a['cliente'] ?? null, $a['plantas'] ?? null]);
    return '<tr>'
        . '<td data-label="Gravedad">' . ($a['clase'] === 'FUENTE' ? tcTag('nd', 'Falta un dato') : tcGravedad($a['gravedad'])) . '</td>'
        . '<td data-label="NV">' . $nv . '</td>'
        . '<td data-label="Diferencia"><strong>' . tcE($a['titulo']) . '</strong><br><small class="pr-muted">' . tcE($a['texto']) . '</small>'
        . ($quien ? '<br><small class="pr-muted">' . tcE(implode(' · ', $quien)) . '</small>' : '') . '</td>'
        . '<td data-label="Tipo">' . tcE(TC_CLASES[$a['clase']] ?? $a['clase']) . '<br><small class="pr-muted">' . tcE($a['grupo']) . '</small>'
        . ($a['clase'] === 'FUENTE' ? '' : '<br>' . tcConfianza($a['confianza'])) . '</td>'
        . '<td data-label="Revisa">' . tcE($a['responsable']) . '</td>'
        . '<td data-label="' . ($resuelta ? 'Vista entre' : 'Desde') . '">' . ($resuelta ? tcE($a['desde']) . '<br><small class="pr-muted">hasta ' . tcE($a['hasta']) . '</small>'
            : ($a['desde'] !== null ? tcE($a['desde']) : '<small class="pr-muted">Recién detectada</small>')) . '</td>'
        . '</tr>';
}

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css?v=20261206">

<section class="hero admin-hero">
    <div>
        <h1>Trazabilidad Central · Diferencias</h1>
        <p>Diferencias entre Paletizado y SAP, sobre-despachos, sobrantes, artículos, cantidades e intercompañía, con su gravedad y nivel de confianza. Cada una indica dónde mirar, no la causa. Haz clic en una NV para ver su ficha 360. Solo lectura.</p>
    </div>
</section>

<section class="section">
    <?= tcVistas('diferencias') ?>

    <div class="panel admin-panel">
        <form method="get" class="tc-filtros" autocomplete="off">
            <label class="tc-campo"><span>Empresa</span>
                <select name="empresa">
                    <option value="">Ambas</option>
                    <?php foreach (['INNPACK', 'FARET'] as $e): ?><option value="<?= $e ?>"<?= $filtros['empresa'] === $e ? ' selected' : '' ?>><?= $e ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Gravedad</span>
                <select name="gravedad">
                    <option value="">Todas</option>
                    <?php foreach (['Alta', 'Media', 'Baja'] as $g): ?><option value="<?= $g ?>"<?= $filtros['gravedad'] === $g ? ' selected' : '' ?>><?= $g ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Clase</span>
                <select name="clase">
                    <option value="">Todas</option>
                    <?php foreach (TC_CLASES as $clave => $texto): ?><option value="<?= tcE($clave) ?>"<?= $filtros['clase'] === $clave ? ' selected' : '' ?>><?= tcE($texto) ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Tipo</span>
                <select name="grupo">
                    <option value="">Todos</option>
                    <?php foreach (TC_GRUPOS as $g): ?><option value="<?= tcE($g) ?>"<?= $filtros['grupo'] === $g ? ' selected' : '' ?>><?= tcE($g) ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Confianza</span>
                <select name="confianza">
                    <option value="">Todas</option>
                    <?php foreach (['Alta', 'Media', 'Baja', 'No disponible'] as $c): ?><option value="<?= tcE($c) ?>"<?= $filtros['confianza'] === $c ? ' selected' : '' ?>><?= tcE($c) ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Planta (paletizado)</span>
                <select name="planta">
                    <option value="">Todas</option>
                    <?php foreach (array_unique(array_merge($p['plantas'] ?? [], $filtros['planta'] !== '' ? [$filtros['planta']] : [])) as $pl): ?>
                        <option value="<?= tcE($pl) ?>"<?= $filtros['planta'] === $pl ? ' selected' : '' ?>><?= tcE($pl) ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>NV desde</span><input type="date" name="desde" value="<?= tcE($filtros['desde']) ?>"></label>
            <label class="tc-campo"><span>NV hasta</span><input type="date" name="hasta" value="<?= tcE($filtros['hasta']) ?>"></label>
            <label class="tc-campo"><span>Estado NV</span>
                <select name="estado">
                    <option value="">Todas</option>
                    <option value="abierta"<?= $filtros['estado'] === 'abierta' ? ' selected' : '' ?>>Abiertas</option>
                    <option value="cerrada"<?= $filtros['estado'] === 'cerrada' ? ' selected' : '' ?>>Cerradas o canceladas</option>
                </select>
            </label>
            <label class="tc-campo tc-campo-texto"><span>Cliente</span><input type="search" name="cliente" value="<?= tcE($filtros['cliente']) ?>" maxlength="60" placeholder="Código o nombre"></label>
            <label class="tc-campo tc-campo-texto"><span>Artículo</span><input type="search" name="articulo" value="<?= tcE($filtros['articulo']) ?>" maxlength="60" placeholder="Código o descripción"></label>
            <label class="tc-campo tc-campo-check"><input type="checkbox" name="resueltas" value="1"<?= $filtros['resueltas'] === '1' ? ' checked' : '' ?>> <span>Ver también las resueltas (90 días)</span></label>
            <div class="tc-acciones">
                <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-funnel"></i> Filtrar</button>
                <?php if ($filtrosActivos): ?><a class="admin-btn admin-btn-secondary" href="/modules/trazabilidad/diferencias/">Limpiar</a><?php endif; ?>
            </div>
        </form>
    </div>

    <?php foreach (array_unique($avisos) as $a): ?>
        <div class="admin-alert admin-alert-warning" role="status"><?= tcE($a) ?></div>
    <?php endforeach; ?>
    <?php if ($error !== null): ?>
        <div class="admin-alert admin-alert-error" role="alert"><?= tcE($error) ?></div>
    <?php endif; ?>

    <?php if ($p !== null): $d = $p['datos']; ?>
        <div class="panel admin-panel tc-ficha">
            <ul class="tc-fuentes" aria-label="Estado de las fuentes">
                <?php foreach ($p['fuentes'] as $f): ?>
                    <li class="<?= $f['ok'] ? 'tc-ok' : 'tc-falla' ?>">
                        <i class="bi <?= $f['ok'] ? 'bi-check-circle' : 'bi-exclamation-triangle' ?>" aria-hidden="true"></i>
                        <strong><?= tcE($f['nombre']) ?></strong>
                        <span><?= tcE($f['mensaje'] ?? '') ?></span>
                    </li>
                <?php endforeach; ?>
            </ul>
            <?php if ($d['aviso'] !== null): ?>
                <div class="admin-alert admin-alert-warning" role="status"><?= tcE($d['aviso']) ?></div>
            <?php endif; ?>

            <?php if ($todas): ?>
                <p class="tc-chips" aria-label="Diferencias por gravedad y clase">
                    <?php foreach (['Alta', 'Media', 'Baja'] as $g): if (($porGravedad[$g] ?? 0) > 0): ?>
                        <a class="tc-chip<?= $filtros['gravedad'] === $g ? ' tc-chip-activo' : '' ?>" href="<?= tcUrl($filtros, ['gravedad' => $g, 'clase' => null, 'pagina' => null]) ?>"><?= tcGravedad($g) ?> <strong><?= tcN($porGravedad[$g]) ?></strong></a>
                    <?php endif; endforeach; ?>
                    <?php foreach (TC_CLASES as $c => $texto): if (($porClase[$c] ?? 0) > 0): ?>
                        <a class="tc-chip<?= $filtros['clase'] === $c ? ' tc-chip-activo' : '' ?>" href="<?= tcUrl($filtros, ['clase' => $c, 'gravedad' => null, 'pagina' => null]) ?>"><?= tcE($texto) ?> <strong><?= tcN($porClase[$c]) ?></strong></a>
                    <?php endif; endforeach; ?>
                </p>
                <p class="tc-chips" aria-label="Diferencias por tipo">
                    <?php foreach (TC_GRUPOS as $g): if (($porGrupo[$g] ?? 0) > 0): ?>
                        <a class="tc-chip<?= $filtros['grupo'] === $g ? ' tc-chip-activo' : '' ?>" href="<?= tcUrl($filtros, ['grupo' => $g, 'pagina' => null]) ?>"><?= tcE($g) ?> <strong><?= tcN($porGrupo[$g]) ?></strong></a>
                    <?php endif; endforeach; ?>
                </p>
            <?php endif; ?>

            <section class="tc-tramo" aria-labelledby="tc-vigentes">
                <h3 id="tc-vigentes">Vigentes <small class="pr-muted"><?= tcN($total) ?><?= $filtrosActivos ? ' con los filtros aplicados' : '' ?></small></h3>
                <?php if ($total === 0): ?>
                    <p class="pr-muted">No hay diferencias que cumplan los filtros.</p>
                <?php else: ?>
                    <div class="admin-table-wrap">
                        <table class="admin-table tc-tabla">
                            <thead><tr><th>Gravedad</th><th>NV</th><th>Diferencia</th><th>Tipo</th><th>Revisa</th><th>Desde</th></tr></thead>
                            <tbody><?php foreach ($visibles as $a) { echo tcFilaAlerta($a); } ?></tbody>
                        </table>
                    </div>
                    <?php if ($paginas > 1): ?>
                        <nav class="tc-paginacion" aria-label="Páginas">
                            <span>Mostrando <?= tcN(($pagina - 1) * TC_POR_PAGINA + 1) ?>–<?= tcN(min($total, $pagina * TC_POR_PAGINA)) ?> de <?= tcN($total) ?></span>
                            <?php if ($pagina > 1): ?><a class="admin-btn admin-btn-secondary" href="<?= tcUrl($filtros, ['pagina' => $pagina - 1]) ?>">Anterior</a><?php endif; ?>
                            <span>Página <?= $pagina ?> de <?= $paginas ?></span>
                            <?php if ($pagina < $paginas): ?><a class="admin-btn admin-btn-secondary" href="<?= tcUrl($filtros, ['pagina' => $pagina + 1]) ?>">Siguiente</a><?php endif; ?>
                        </nav>
                    <?php endif; ?>
                <?php endif; ?>
            </section>

            <?php if ($filtros['resueltas'] === '1'): ?>
                <section class="tc-tramo" aria-labelledby="tc-resueltas">
                    <h3 id="tc-resueltas">Resueltas en los últimos 90 días <small class="pr-muted"><?= tcN(count($resueltas)) ?></small></h3>
                    <?php if (!$resueltas): ?>
                        <p class="pr-muted">No hay diferencias resueltas que cumplan los filtros.</p>
                    <?php else: ?>
                        <div class="admin-table-wrap">
                            <table class="admin-table tc-tabla">
                                <thead><tr><th>Gravedad</th><th>NV</th><th>Diferencia</th><th>Tipo</th><th>Revisa</th><th>Vista entre</th></tr></thead>
                                <tbody><?php foreach (array_slice($resueltas, 0, 200) as $a) { echo tcFilaAlerta($a, true); } ?></tbody>
                            </table>
                        </div>
                        <?php if (count($resueltas) > 200): ?><p class="pr-muted tc-nota">Se muestran las 200 más recientes: usa los filtros para acotar.</p><?php endif; ?>
                    <?php endif; ?>
                </section>
            <?php endif; ?>

            <section class="tc-tramo" aria-labelledby="tc-no-comparables">
                <h3 id="tc-no-comparables">Comparaciones que aún no se pueden hacer</h3>
                <ul class="tc-nota">
                    <?php foreach ($p['noComparables'] as $n): ?><li><?= tcE($n) ?></li><?php endforeach; ?>
                </ul>
            </section>

            <details class="tc-detalle">
                <summary>Cómo leer este panel y sus límites</summary>
                <ul class="tc-nota">
                    <?php foreach ($p['criterios'] as $c): ?><li><?= tcE($c) ?></li><?php endforeach; ?>
                    <li>Datos SAP: <?= tcN($d['nvGuardadas']) ?> NV guardadas<?= $d['ultimoListado'] ? ', último listado ' . tcE($d['ultimoListado']) : '' ?>. Panel generado <?= tcE($p['generado']) ?>.</li>
                </ul>
            </details>
        </div>
    <?php endif; ?>
</section>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
