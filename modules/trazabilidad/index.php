<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('trazabilidad_central');
require_once __DIR__ . '/_api.php';

// Trazabilidad Central, fase 1: buscador por NP/OT o NV y ficha 360. Solo lectura; los datos los arma Formularios.Api.
const TC_TIPOS = [
    'np' => ['NP / OT', 'np', null],
    'nv-faret' => ['NV FARET', 'nv', 'FARET'],
    'nv-innpack' => ['NV INNPACK', 'nv', 'INNPACK'],
];
const TC_CATEGORIAS = [
    'CUADRA' => 'Cuadra', 'STOCK_PROBABLE' => 'Stock probable en planta', 'SIN_DESPACHO' => 'Sin despachos aún',
    'DIF_MENOR' => 'Diferencia menor', 'FACTOR_PENDIENTE' => 'Conversión por confirmar',
    'SALDO_MAYOR_QUE_PENDIENTE' => 'Saldo mayor que lo pendiente', 'CERRADA_CON_SALDO' => 'NV cerrada con saldo',
    'SOBRE_DESPACHO' => 'Despacho mayor que lo paletizado', 'SIN_PALLETS' => 'Sin pallets registrados', 'SIN_DATOS_SAP' => 'Sin datos de SAP',
    'SIN_DATOS_PALETIZADO' => 'Paletizado no disponible', 'PALLETS_SIN_CANTIDAD' => 'Pallets sin cantidad', 'FUERA_DE_ALCANCE' => 'Venta dentro del grupo',
];

$tipo = array_key_exists($_GET['tipo'] ?? '', TC_TIPOS) ? $_GET['tipo'] : 'np';
$numeroTexto = trim((string) ($_GET['numero'] ?? ''));
$ficha = null;
$error = null;
if ($numeroTexto !== '') {
    if (preg_match('/^[0-9]{1,9}$/', $numeroTexto) && (int) $numeroTexto > 0) {
        $usuario = (string) (currentUser()['username'] ?? '');   // identificador unico: limite por usuario y auditoria en la API
        session_write_close();   // la consulta puede tardar: no bloquear otras pestañas de la misma sesion
        [, $apiTipo, $apiEmpresa] = TC_TIPOS[$tipo];
        $r = tcFicha($apiTipo, $apiEmpresa, (int) $numeroTexto, $usuario);
        $ficha = $r['datos'];
        $error = $r['error'];
    } else {
        $error = 'Escribe solo el número (hasta 9 dígitos), sin letras ni espacios.';
    }
}

function tcE($v): string { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }
function tcN($v): string { return $v === null ? '—' : number_format((float) $v, 0, ',', '.'); }
function tcTag(string $tipo, string $texto = ''): string
{
    $clases = ['real' => 'Real', 'doc' => 'Documental', 'est' => 'Estimado', 'nd' => 'No disponible'];
    return '<span class="tc-tag tc-' . $tipo . '">' . tcE($texto !== '' ? $texto : $clases[$tipo]) . '</span>';
}
function tcConfianza(string $c): string
{
    $clase = ['Alta' => 'badge-success', 'Media' => 'badge-warning', 'Baja' => 'badge-danger'][$c] ?? null;
    return $clase ? '<span class="badge ' . $clase . '">Confianza ' . tcE(mb_strtolower($c)) . '</span>' : tcTag('nd');
}
function tcLink(string $tipo, $numero, string $texto): string
{
    return '<a href="?' . tcE(http_build_query(['tipo' => $tipo, 'numero' => $numero])) . '">' . tcE($texto) . '</a>';
}
function tcPaso(string $titulo, ?string $valor, string $tag, string $nota = ''): string
{
    return '<div class="tc-paso"><span class="tc-paso-titulo">' . tcE($titulo) . '</span><strong>' . ($valor === null ? '—' : tcE($valor)) . '</strong>'
        . $tag . ($nota !== '' ? '<small>' . tcE($nota) . '</small>' : '') . '</div>';
}
function tcLineas(array $nv): string
{
    $h = '<details class="tc-detalle"><summary>Líneas de la NV ' . tcE($nv['docNum']) . '</summary><div class="admin-table-wrap"><table class="admin-table">'
        . '<thead><tr><th>Línea</th><th>Artículo</th><th class="tc-num">Cantidad</th><th class="tc-num">Pendiente</th><th class="tc-num">Despachado</th><th class="tc-num">Facturado</th><th>Estado</th></tr></thead><tbody>';
    foreach ($nv['lineas'] as $l) {
        $h .= '<tr><td>' . tcE($l['linea']) . '</td><td>' . tcE($l['itemCode']) . '<br><small class="pr-muted">' . tcE($l['descripcion']) . '</small></td>'
            . '<td class="tc-num">' . tcN($l['cantidad']) . ' ' . tcE($l['unidad']) . '</td><td class="tc-num">' . tcN($l['pendiente']) . '</td>'
            . '<td class="tc-num">' . ($nv['despachoOk'] ? tcN($l['despachado']) : '—') . '</td><td class="tc-num">' . ($nv['despachoOk'] ? tcN($l['facturado']) : '—') . '</td>'
            . '<td>' . ($l['cerrada'] ? 'Cerrada' : 'Abierta') . '</td></tr>';
    }
    return $h . '</tbody></table></div></details>';
}
function tcDocumentos(array $nv): array
{
    $t = $nv['totales'];
    $ok = $nv['despachoOk'];
    return [
        tcPaso('Despachado', $ok ? tcN($t['despachado']) : null, $ok ? tcTag('doc', 'SAP · ' . $t['guias'] . ' guías / ' . $t['facturas'] . ' facturas') : tcTag('nd'),
            $ok && $t['palletsDeclarados'] > 0 ? $t['palletsDeclarados'] . ' pallets declarados' : ''),
        tcPaso('Facturado', $ok ? tcN($t['facturado']) : null, $ok ? tcTag('doc', 'SAP') : tcTag('nd'),
            $ok && $t['guiasSinFacturar'] > 0 ? tcN($t['guiasSinFacturar']) . ' en guías sin facturar' : ''),
    ];
}

ob_start();
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css?v=20261205">

<section class="hero admin-hero">
    <div>
        <h1>Trazabilidad Central</h1>
        <p>Sigue una NP, OT o nota de venta desde FARET hasta el despacho al cliente. Cada cifra indica su fuente y si es un dato real, documental, estimado o no disponible. Solo lectura.</p>
    </div>
</section>

<section class="section">
    <div class="panel admin-panel">
        <form method="get" class="tc-buscador" autocomplete="off">
            <label class="tc-campo">
                <span>Buscar por</span>
                <select name="tipo">
                    <?php foreach (TC_TIPOS as $clave => [$etiqueta]): ?>
                        <option value="<?= tcE($clave) ?>"<?= $clave === $tipo ? ' selected' : '' ?>><?= tcE($etiqueta) ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <label class="tc-campo tc-campo-numero">
                <span>Número</span>
                <input type="text" name="numero" value="<?= tcE($numeroTexto) ?>" inputmode="numeric" pattern="[0-9]{1,9}" maxlength="9" required autofocus placeholder="Ej.: 22669">
            </label>
            <button type="submit" class="admin-btn admin-btn-primary"><i class="bi bi-search"></i> Buscar</button>
        </form>
        <p class="tc-leyenda pr-muted">Tipo de dato: <?= tcTag('real') ?> lo registra un sistema operativo · <?= tcTag('doc') ?> documento SAP · <?= tcTag('est') ?> cálculo de este módulo · <?= tcTag('nd') ?> ningún sistema autorizado lo entrega todavía</p>
    </div>

    <?php if ($error !== null): ?>
        <div class="admin-alert admin-alert-error" role="alert"><?= tcE($error) ?></div>
    <?php endif; ?>

    <?php if ($ficha !== null):
        $faret = $ficha['nvFaret'];
        $prod = $ficha['produccion'];
        $ic = $ficha['intercompania'];
        $hayDatos = $faret !== null || $ficha['innpack'] !== [] || $prod['procesos'] !== [];
    ?>
        <div class="panel admin-panel tc-ficha">
            <header class="tc-cabecera">
                <div>
                    <h2><?= $ficha['np'] !== null ? 'NP ' . tcE($ficha['np']) : 'NV INNPACK ' . tcE($ficha['consulta']['numero']) ?></h2>
                    <p class="pr-muted">
                        <?php if ($faret !== null): ?>NV FARET <?= tcE($faret['docNum']) ?> · <?= tcE($faret['clienteNombre']) ?> · <?php endif; ?>
                        <?php foreach ($ficha['innpack'] as $t): ?>NV INNPACK <?= tcLink('nv-innpack', $t['nvInnpack'], (string) $t['nvInnpack']) ?> · <?php endforeach; ?>
                        Consultado <?= tcE($ficha['generado']) ?>
                    </p>
                </div>
            </header>

            <ul class="tc-fuentes" aria-label="Estado de las fuentes">
                <?php foreach ($ficha['fuentes'] as $f): ?>
                    <li class="<?= $f['ok'] ? 'tc-ok' : 'tc-falla' ?>">
                        <i class="bi <?= $f['ok'] ? 'bi-check-circle' : 'bi-exclamation-triangle' ?>" aria-hidden="true"></i>
                        <strong><?= tcE($f['nombre']) ?></strong>
                        <span><?= tcE($f['mensaje'] ?? ($f['ok'] ? 'Disponible' : 'No disponible')) ?><?= $f['consultado'] ? ' · ' . tcE(substr($f['consultado'], 11)) : '' ?></span>
                    </li>
                <?php endforeach; ?>
            </ul>

            <?php if (!$hayDatos): ?>
                <div class="admin-alert admin-alert-warning" role="status">No se encontraron datos para este número en las fuentes disponibles. Revisa el tipo de búsqueda (NP, NV FARET o NV INNPACK).</div>
            <?php endif; ?>

            <section class="tc-tramo">
                <h3><span class="tc-empresa">FARET</span> Fabricación y venta</h3>
                <?php if ($faret === null): ?>
                    <p class="pr-muted">No hay NV FARET para esta consulta en SAP.</p>
                <?php else: ?>
                    <div class="tc-flujo">
                        <?= tcPaso('Solicitado vigente', tcN($faret['totales']['solicitadoVigente']), tcTag('doc', 'SAP · NV ' . $faret['estado']), 'Pendiente ' . tcN($faret['totales']['pendiente'])) ?>
                        <?php $conEstado = count(array_filter($prod['procesos'], fn($p) => $p['estatus'] !== null)); ?>
                        <?= tcPaso('Avance de fabricación', $prod['ok'] && $prod['procesos'] !== [] ? ($conEstado > 0 ? $prod['cerrados'] . ' de ' . $conEstado . ' procesos cerrados' : count($prod['procesos']) . ' procesos') : null,
                            $prod['ok'] && $prod['procesos'] !== [] ? tcTag('real', 'FPS') : tcTag('nd'), $prod['ok'] && $prod['procesos'] !== [] && $conEstado < count($prod['procesos']) ? 'Sin estado en ' . (count($prod['procesos']) - $conEstado) . ' procesos' : '') ?>
                        <?= tcPaso('Producido', null, tcTag('nd'), 'Requiere consulta FPS sin SAP (R6)') ?>
                        <?= tcPaso('Liberado Calidad', null, tcTag('nd'), 'Pendiente decisión D3') ?>
                        <?= implode('', tcDocumentos($faret)) ?>
                    </div>
                    <p class="tc-nota"><strong><?= tcE(['VENTA_DIRECTA' => 'Venta directa', 'PLIEGO' => 'Intercompañía: pliego', 'ESTUCHE_MISMO_ITEM' => 'Intercompañía: estuche terminado', 'INTERCOMPANIA' => 'Intercompañía', 'DESCONOCIDO' => 'Sin NV FARET'][$ic['tipo']] ?? $ic['tipo']) ?>.</strong>
                        <?= tcE($ic['texto']) ?>
                        <?php if ($ic['saldoEstimado'] !== null): ?> Diferencia FARET → INNPACK → cliente: <strong><?= tcN($ic['saldoEstimado']) ?></strong> <?= tcTag('est', 'Estimado · vínculo inferido') ?><?php endif; ?>
                    </p>
                    <?= tcLineas($faret) ?>
                <?php endif; ?>
            </section>

            <?php foreach ($ficha['innpack'] as $t):
                $nv = $t['nv'];
                $c = $t['conciliacion'];
            ?>
                <section class="tc-tramo">
                    <h3><span class="tc-empresa">INNPACK</span> NV <?= tcE($t['nvInnpack']) ?> · armado y despacho al cliente</h3>
                    <p class="pr-muted">Vínculo con la NP: <?= tcE($t['vinculo']) ?><?php if ($t['npsPallets'] !== []): ?> · NP de los pallets:
                        <?= implode(', ', array_map(fn($n) => tcLink('np', $n, (string) $n), $t['npsPallets'])) ?><?php endif; ?>
                        <?php if ($nv !== null): ?> · <?= tcE($nv['clienteNombre']) ?> · NV <?= tcE(mb_strtolower($nv['estado'])) ?><?php endif; ?></p>
                    <?php if ($nv === null): ?>
                        <p class="pr-muted">SAP no entregó esta NV: solo se muestran sus pallets.</p>
                    <?php endif; ?>
                    <div class="tc-flujo">
                        <?php if ($nv !== null): ?>
                            <?= tcPaso('Solicitado vigente', tcN($nv['totales']['solicitadoVigente']), tcTag('doc', 'SAP'), 'Pendiente ' . tcN($nv['totales']['pendiente'])) ?>
                        <?php endif; ?>
                        <?= tcPaso('Paletizado', $t['pallets']['cantidad'] > 0 ? tcN($t['pallets']['unidades']) : null,
                            $t['pallets']['cantidad'] > 0 ? tcTag('real', $t['pallets']['cantidad'] . ' pallets') : tcTag('nd', $c['categoria'] === 'SIN_DATOS_PALETIZADO' ? 'No disponible' : 'Sin pallets'),
                            $t['pallets']['primero'] ? 'Del ' . substr($t['pallets']['primero'], 0, 10) . ' al ' . substr($t['pallets']['ultimo'], 0, 10) : '') ?>
                        <?= tcPaso('Liberado Calidad', null, tcTag('nd'), 'Pendiente decisión D3') ?>
                        <?php if ($nv !== null): ?><?= implode('', tcDocumentos($nv)) ?><?php endif; ?>
                        <?php $conSaldo = in_array($c['categoria'], ['SIN_PALLETS', 'SIN_DATOS_SAP', 'SIN_DATOS_PALETIZADO', 'PALLETS_SIN_CANTIDAD', 'FUERA_DE_ALCANCE', 'FACTOR_PENDIENTE'], true) === false; ?>
                        <div class="tc-paso tc-paso-estimado">
                            <span class="tc-paso-titulo">En planta</span>
                            <strong><?= $conSaldo && $c['saldo'] > 0 ? '≈ ' . tcN($c['saldo']) : ($conSaldo ? '0' : '—') ?></strong>
                            <?= $conSaldo ? tcTag('est', $c['palletsEq'] !== null ? '≈ ' . number_format(abs((float) $c['palletsEq']), 1, ',', '.') . ' pallets eq.' : 'Estimado') : tcTag('nd') ?>
                            <small><?= tcE(TC_CATEGORIAS[$c['categoria']] ?? $c['categoria']) ?></small>
                        </div>
                    </div>
                    <p class="tc-nota"><?= tcConfianza($c['confianza']) ?> <?= tcE($c['explicacion']) ?>
                        <?php if ($conSaldo): ?> Cálculo: paletizado <?= tcN($c['unidades']) ?> − despachado <?= tcN($c['despachado']) ?> = <?= tcN($c['saldo']) ?>.<?php endif; ?></p>
                    <?php if ($c['factor'] !== null): ?>
                        <div class="admin-alert admin-alert-warning tc-factor" role="note">
                            <strong>Regla <?= tcE(mb_strtolower($c['factor']['estado'])) ?> (no confirmada):</strong> <?= tcE($c['factor']['descripcion']) ?>.
                            Con el factor × <?= tcE(str_replace('.', ',', (string) $c['factor']['factor'])) ?> lo paletizado serían <?= tcN($c['factor']['unidadesConFactor']) ?>
                            y el saldo <?= tcN($c['factor']['saldoConFactor']) ?>. Esta cifra no se usa hasta que Producción la confirme.
                        </div>
                    <?php endif; ?>
                    <?php if ($t['pallets']['porItem'] !== []): ?>
                        <details class="tc-detalle"><summary>Pallets por artículo</summary><div class="admin-table-wrap"><table class="admin-table">
                            <thead><tr><th>Artículo (registrado en el pallet)</th><th class="tc-num">Pallets</th><th class="tc-num">Unidades</th></tr></thead><tbody>
                            <?php foreach ($t['pallets']['porItem'] as $i): ?>
                                <tr><td><?= tcE($i['sku'] ?? 'Sin artículo') ?></td><td class="tc-num"><?= tcN($i['pallets']) ?></td><td class="tc-num"><?= tcN($i['unidades']) ?></td></tr>
                            <?php endforeach; ?>
                            </tbody></table></div></details>
                    <?php endif; ?>
                    <?php if ($nv !== null): ?><?= tcLineas($nv) ?><?php endif; ?>
                </section>
            <?php endforeach; ?>

            <section class="tc-tramo">
                <h3>Diferencias entre sistemas</h3>
                <?php if ($ficha['diferencias'] === []): ?>
                    <p class="pr-muted">No se detectaron diferencias con los datos disponibles.</p>
                <?php else: ?>
                    <div class="admin-table-wrap"><table class="admin-table">
                        <thead><tr><th>Tipo</th><th>Tema</th><th>Qué pasa</th><th>Responsable</th></tr></thead><tbody>
                        <?php foreach ($ficha['diferencias'] as $d): ?>
                            <tr>
                                <td><?= ['revisar' => '<span class="badge badge-danger">Revisar</span>', 'pregunta' => '<span class="badge badge-warning">Pregunta</span>'][$d['severidad']] ?? tcTag('nd', 'Informativo') ?></td>
                                <td><?= tcE($d['tema']) ?></td><td><?= tcE($d['texto']) ?></td><td><?= tcE($d['responsable']) ?></td>
                            </tr>
                        <?php endforeach; ?>
                        </tbody></table></div>
                <?php endif; ?>
            </section>

            <details class="tc-detalle tc-tramo">
                <summary>Ruta de fabricación (FPS)</summary>
                <p class="pr-muted"><?= tcE($prod['nota']) ?></p>
                <?php if ($prod['procesos'] !== []): ?>
                    <div class="admin-table-wrap"><table class="admin-table">
                        <thead><tr><th>Proceso</th><th>Carpeta</th><th>Pliego</th><th>Máquina</th><th>Estado</th></tr></thead><tbody>
                        <?php foreach ($prod['procesos'] as $p): ?>
                            <tr><td><?= tcE($p['proceso']) ?> <small class="pr-muted">#<?= tcE($p['idProceso']) ?></small></td><td><?= tcE($p['carpeta']) ?></td>
                                <td><?= tcE($p['pliego'] ?? '—') ?></td><td><?= tcE($p['maquina'] ?? '—') ?></td>
                                <td><?= $p['estatus'] === null ? 'Sin dato' : ($p['estatus'] === 30 ? 'Cerrado' : 'Estatus ' . tcE($p['estatus'])) ?></td></tr>
                        <?php endforeach; ?>
                        </tbody></table></div>
                <?php endif; ?>
            </details>

            <p class="tc-nota pr-muted"><?= tcE($ficha['calidad']['motivo']) ?> El cálculo es documental: no identifica qué pallet salió en cada despacho.</p>
        </div>
    <?php endif; ?>
</section>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
