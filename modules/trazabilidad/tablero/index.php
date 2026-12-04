<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('trazabilidad_central');
require_once dirname(__DIR__) . '/_api.php';
require_once dirname(__DIR__) . '/_ui.php';

// Trazabilidad Central, fase 2: tablero por NV de FARET e INNPACK. Solo lectura; Formularios.Api lo calcula con las NV
// guardadas (sin llamar a SAP en cada consulta) y los pallets de la temporada. Cada fila lleva a la ficha 360 de la fase 1.
const TC_POR_PAGINA = 50;
$textoValido = static fn(string $v): bool => (bool) preg_match("/^[\p{L}\p{N} .,_\/&()#'+-]{1,60}\$/u", $v);
$fechaValida = static fn(string $v): bool => (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) && checkdate((int) substr($v, 5, 2), (int) substr($v, 8, 2), (int) substr($v, 0, 4));

// Filtros: lo que no es valido se descarta (y se avisa) en vez de enviarse a la API.
$filtros = [];
$avisos = [];
$entrada = static fn(string $k): string => trim((string) ($_GET[$k] ?? ''));
foreach (['empresa' => ['FARET', 'INNPACK'], 'estado' => ['abierta', 'cerrada'], 'categoria' => array_keys(TC_CATEGORIAS)] as $k => $permitidos) {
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
$r = tcTablero($filtros, $usuario);
$t = $r['datos'];
$error = $r['error'];

$filas = $t['filas'] ?? [];
$total = count($filas);
$paginas = max(1, (int) ceil($total / TC_POR_PAGINA));
$pagina = min($pagina, $paginas);
$visibles = array_slice($filas, ($pagina - 1) * TC_POR_PAGINA, TC_POR_PAGINA);
$filtrosActivos = array_filter($filtros, static fn($v) => $v !== '');

function tcUrl(array $filtros, array $cambios = []): string
{
    return '?' . tcE(http_build_query(array_filter(array_merge($filtros, $cambios), static fn($v) => $v !== '' && $v !== null)));
}

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css?v=20261206">

<section class="hero admin-hero">
    <div>
        <h1>Trazabilidad Central · Tablero</h1>
        <p>Indicadores por nota de venta de FARET e INNPACK: producido, paletizado, liberado, despachado y facturado, con el stock estimado de producto terminado y su nivel de confianza. Haz clic en una NV para ver su ficha 360. Solo lectura.</p>
    </div>
</section>

<section class="section">
    <?= tcVistas('tablero') ?>

    <div class="panel admin-panel">
        <form method="get" class="tc-filtros" autocomplete="off">
            <label class="tc-campo"><span>Empresa</span>
                <select name="empresa">
                    <option value="">Ambas</option>
                    <?php foreach (['INNPACK', 'FARET'] as $e): ?><option value="<?= $e ?>"<?= $filtros['empresa'] === $e ? ' selected' : '' ?>><?= $e ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo"><span>Planta (paletizado)</span>
                <select name="planta">
                    <option value="">Todas</option>
                    <?php foreach (array_unique(array_merge($t['plantas'] ?? [], $filtros['planta'] !== '' ? [$filtros['planta']] : [])) as $p): ?>
                        <option value="<?= tcE($p) ?>"<?= $filtros['planta'] === $p ? ' selected' : '' ?>><?= tcE($p) ?></option>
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
            <label class="tc-campo"><span>Situación</span>
                <select name="categoria">
                    <option value="">Todas</option>
                    <?php foreach (TC_CATEGORIAS as $clave => $texto): ?><option value="<?= tcE($clave) ?>"<?= $filtros['categoria'] === $clave ? ' selected' : '' ?>><?= tcE($texto) ?></option><?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo tc-campo-texto"><span>Cliente</span><input type="search" name="cliente" value="<?= tcE($filtros['cliente']) ?>" maxlength="60" placeholder="Código o nombre"></label>
            <label class="tc-campo tc-campo-texto"><span>Artículo</span><input type="search" name="articulo" value="<?= tcE($filtros['articulo']) ?>" maxlength="60" placeholder="Código o descripción"></label>
            <div class="tc-acciones">
                <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-funnel"></i> Filtrar</button>
                <?php if ($filtrosActivos): ?><a class="admin-btn admin-btn-secondary" href="/modules/trazabilidad/tablero/">Limpiar</a><?php endif; ?>
            </div>
        </form>
    </div>

    <?php foreach (array_unique($avisos) as $a): ?>
        <div class="admin-alert admin-alert-warning" role="status"><?= tcE($a) ?></div>
    <?php endforeach; ?>
    <?php if ($error !== null): ?>
        <div class="admin-alert admin-alert-error" role="alert"><?= tcE($error) ?></div>
    <?php endif; ?>

    <?php if ($t !== null): $d = $t['datos']; ?>
        <div class="panel admin-panel tc-ficha">
            <ul class="tc-fuentes" aria-label="Estado de las fuentes">
                <?php foreach ($t['fuentes'] as $f): ?>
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
            <?php $al = $t['alertas'] ?? null; if ($al && array_sum($al) > 0): $base = array_intersect_key($filtros, array_flip(['empresa', 'planta', 'desde', 'hasta', 'estado', 'cliente', 'articulo'])); ?>
                <p class="tc-chips tc-alertas" aria-label="Diferencias detectadas">
                    <strong><i class="bi bi-exclamation-diamond" aria-hidden="true"></i> Diferencias:</strong>
                    <?php foreach (['Alta', 'Media', 'Baja'] as $g): if (($al[$g] ?? 0) > 0): ?>
                        <a class="tc-chip" href="/modules/trazabilidad/diferencias/<?= tcUrl($base, ['gravedad' => $g]) ?>"><?= tcGravedad($g) ?> <strong><?= tcN($al[$g]) ?></strong></a>
                    <?php endif; endforeach; ?>
                    <?php if (($al['FUENTE'] ?? 0) > 0): ?>
                        <a class="tc-chip" href="/modules/trazabilidad/diferencias/<?= tcUrl($base, ['clase' => 'FUENTE']) ?>">Datos que faltan <strong><?= tcN($al['FUENTE']) ?></strong></a>
                    <?php endif; ?>
                </p>
            <?php endif; ?>

            <?php foreach ($t['empresas'] as $e): $innpack = $e['empresa'] === 'INNPACK'; ?>
                <section class="tc-tramo" aria-labelledby="tc-res-<?= tcE($e['empresa']) ?>">
                    <h3 id="tc-res-<?= tcE($e['empresa']) ?>"><span class="tc-empresa"><?= tcE($e['empresa']) ?></span> <?= tcN($e['nvs']) ?> NV</h3>
                    <?php if ($innpack): ?><p class="pr-muted tc-nota">Despachado, facturado y pendiente se calculan sobre las NV con pallets de la temporada, la misma base que el paletizado. Las NV sin pallets están en el detalle.</p><?php endif; ?>
                    <div class="tc-flujo">
                        <?= tcPaso('Producido', null, tcTag('nd'), 'Falta fuente autorizada (R6)') ?>
                        <?= tcPaso('Paletizado', $innpack && $e['paletizado'] !== null ? tcN($e['paletizado']) : null,
                            $innpack ? ($e['paletizado'] !== null ? tcTag('real', 'Paletizado · ' . tcN($e['pallets']) . ' pallets') : tcTag('nd')) : tcTag('nd', 'No aplica'),
                            $innpack ? '' : 'El registro de paletizado es de INNPACK') ?>
                        <?= tcPaso('Liberado', null, tcTag('nd'), 'Falta fuente de Calidad (D3)') ?>
                        <?= tcPaso('Despachado', tcN($e['despachado']), tcTag('doc', 'SAP · neto'), $e['guiasSinFacturar'] > 0 ? tcN($e['guiasSinFacturar']) . ' en guías sin facturar' : '') ?>
                        <?= tcPaso('Facturado', tcN($e['facturado']), tcTag('doc', 'SAP')) ?>
                        <?= tcPaso('Pendiente NV', tcN($e['pendiente']), tcTag('doc', 'SAP'), 'Por despachar según las NV') ?>
                    </div>
                    <div class="tc-flujo">
                        <div class="tc-paso tc-paso-estimado">
                            <span class="tc-paso-titulo">Stock estimado en planta</span>
                            <strong><?= $e['stockEstimado'] === null ? '—' : tcN($e['stockEstimado']) ?></strong>
                            <?= $e['stockEstimado'] === null ? tcTag('nd') : tcTag('est', 'Paletizado − despacho neto SAP') ?>
                            <small><?= tcE($e['notaStock']) ?></small>
                        </div>
                        <?php if ($e['stockEstimado'] !== null): ?>
                            <?= tcPaso('Confianza alta', tcN($e['stockAlta']), tcConfianza('Alta')) ?>
                            <?= tcPaso('Confianza media', tcN($e['stockMedia']), tcConfianza('Media')) ?>
                            <?= tcPaso('Confianza baja', tcN($e['stockBaja']), tcConfianza('Baja'), 'Revisar antes de usar') ?>
                            <?php if ((float) $e['saldoNegativo'] !== 0.0): ?><?= tcPaso('Saldos negativos', tcN($e['saldoNegativo']), tcTag('est', 'No se descuentan'), 'Despachado más que paletizado') ?><?php endif; ?>
                            <?php if ((float) $e['saldoFactorPendiente'] !== 0.0): ?><?= tcPaso('Con conversión por confirmar', tcN($e['saldoFactorPendiente']), tcTag('est', 'Fuera del stock'), 'Regla en PROPUESTA (Q1)') ?><?php endif; ?>
                        <?php endif; ?>
                        <?php if ($e['nvIntercompania'] > 0): ?>
                            <?= tcPaso('Intercompañía', tcN($e['despachadoIntercompania']), tcTag('doc', 'SAP · aparte'), $e['nvIntercompania'] . ' NV a empresas del grupo') ?>
                        <?php endif; ?>
                    </div>
                    <?php if ($e['porCategoria']): ?>
                        <p class="tc-chips" aria-label="NV por situación">
                            <?php foreach ($e['porCategoria'] as $cat => $n): ?>
                                <a class="tc-chip<?= $filtros['categoria'] === $cat ? ' tc-chip-activo' : '' ?>" href="<?= tcUrl($filtros, ['empresa' => $e['empresa'], 'categoria' => $cat, 'pagina' => null]) ?>">
                                    <?= tcE(TC_CATEGORIAS[$cat] ?? $cat) ?> <strong><?= tcN($n) ?></strong>
                                </a>
                            <?php endforeach; ?>
                        </p>
                    <?php endif; ?>
                    <?php if ($e['nvSinDatos'] > 0): ?><p class="pr-muted tc-nota"><?= tcN($e['nvSinDatos']) ?> NV sin datos completos de SAP: no suman al despacho ni al stock.</p><?php endif; ?>
                </section>
            <?php endforeach; ?>

            <section class="tc-tramo" aria-labelledby="tc-tabla">
                <h3 id="tc-tabla">Detalle por NV <small class="pr-muted"><?= tcN($total) ?> NV<?= $filtrosActivos ? ' con los filtros aplicados' : '' ?></small></h3>
                <?php if ($total === 0): ?>
                    <p class="pr-muted">No hay NV que cumplan los filtros.</p>
                <?php else: ?>
                    <div class="admin-table-wrap">
                        <table class="admin-table tc-tabla">
                            <thead><tr>
                                <th>NV</th><th>Cliente</th><th>Estado</th><th class="tc-num">Pendiente</th><th class="tc-num">Paletizado</th>
                                <th class="tc-num">Despachado</th><th class="tc-num">Facturado</th><th class="tc-num">Saldo estimado</th><th>Situación</th>
                            </tr></thead>
                            <tbody>
                            <?php foreach ($visibles as $f): ?>
                                <tr>
                                    <td data-label="NV"><span class="tc-empresa"><?= tcE($f['empresa']) ?></span> <?= tcEnlaceNv($f['empresa'], (int) $f['docNum'], !in_array($f['estado'], ['Sin leer', 'Ambigua'], true) && $f['categoria'] !== 'NV_AMBIGUA') ?><br><small class="pr-muted"><?= tcE($f['fecha'] ?? '') ?></small></td>
                                    <td data-label="Cliente"><?= tcE($f['cliente'] ?? '—') ?><br><small class="pr-muted"><?= tcE($f['clienteCodigo'] ?? '') ?></small></td>
                                    <td data-label="Estado"><?= tcE($f['estado']) ?></td>
                                    <td data-label="Pendiente" class="tc-num"><?= tcN($f['pendiente']) ?></td>
                                    <td data-label="Paletizado" class="tc-num"><?= $f['paletizado'] === null ? '—' : tcN($f['paletizado']) . '<br><small class="pr-muted">' . tcN($f['pallets']) . ' pallets' . ($f['plantas'] ? ' · ' . tcE($f['plantas']) : '') . '</small>' ?></td>
                                    <td data-label="Despachado" class="tc-num"><?= tcN($f['despachado']) ?></td>
                                    <td data-label="Facturado" class="tc-num"><?= tcN($f['facturado']) ?><?= ($f['guiasSinFacturar'] ?? 0) > 0 ? '<br><small class="pr-muted">' . tcN($f['guiasSinFacturar']) . ' en guías</small>' : '' ?></td>
                                    <td data-label="Saldo estimado" class="tc-num<?= ($f['saldo'] ?? 0) < 0 ? ' tc-negativo' : '' ?>"><?= tcN($f['saldo']) ?><?= $f['palletsEq'] !== null ? '<br><small class="pr-muted">≈ ' . tcE(number_format((float) $f['palletsEq'], 1, ',', '.')) . ' pallets</small>' : '' ?></td>
                                    <td data-label="Situación"><strong><?= tcE(TC_CATEGORIAS[$f['categoria']] ?? $f['categoria']) ?></strong> <?= tcConfianza($f['confianza']) ?><br><small class="pr-muted"><?= tcE($f['explicacion']) ?></small></td>
                                </tr>
                            <?php endforeach; ?>
                            </tbody>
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

            <details class="tc-detalle">
                <summary>Cómo leer este tablero y sus límites</summary>
                <ul class="tc-nota">
                    <?php foreach ($t['limitaciones'] as $l): ?><li><?= tcE($l) ?></li><?php endforeach; ?>
                    <li>Datos SAP: <?= tcN($d['nvGuardadas']) ?> NV guardadas<?= $d['ultimoListado'] ? ', último listado ' . tcE($d['ultimoListado']) : '' ?>. Tablero generado <?= tcE($t['generado']) ?>.</li>
                </ul>
            </details>
        </div>
    <?php endif; ?>
</section>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
