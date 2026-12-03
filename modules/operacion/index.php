<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireLogin();

require_once $_SERVER['DOCUMENT_ROOT'] . '/services/ApiClient.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/config/api.php';

ob_start();

$usuario = currentUser();
$nombreUsuarioActual = $usuario['nombre'];
$hoy = date('Y-m-d');

$hora = (int) date('H');
$saludo = $hora < 12 ? 'Buenos días' : ($hora < 19 ? 'Buenas tardes' : 'Buenas noches');

$verDesarrollo = hasModuleAccess('desarrollo');
$verMejoraContinua = hasModuleAccess('mejora_continua');
// Guardias: solo con RRHH. «Centro de Control» (datos) ya no habilita indicadores de Guardias (2026-12-03).
$verRecorridos = hasModuleAccess('rrhh');
$verRrhh = hasModuleAccess('rrhh');
$verDesgaje = hasModuleAccess('desgaje');
$verCpmPrm = hasModuleAccess('planificacion');
$verControlMoldes = hasModuleAccess('control_moldes');
$verStockMoldes = hasModuleAccess('stock_moldes');
$verMoldes = $verCpmPrm || $verControlMoldes || $verStockMoldes;
$verLogistica = hasModuleAccess('logistica');
$verPilasCartulina = hasModuleAccess('pilas_cartulina');

// ---------------- Mejora Continua: 1 sola llamada a la API, reutilizada para KPIs + alerta + donut ----------------
$ncTotal = 0;
$ncAbiertas = 0;
$ncCerradas = 0;
$misNc = 0;
$ncPorEstado = [];
$ncPorSeveridad = [];

if ($verMejoraContinua) {
    $respuestaNc = ApiClient::getMejoraContinua('no-conformidades');

    if ($respuestaNc['ok'] && is_array($respuestaNc['data'])) {
        $ncTotal = count($respuestaNc['data']);

        foreach ($respuestaNc['data'] as $r) {
            $estado = strtoupper(trim($r['estado'] ?? '')) ?: 'SIN DATO';
            $ncPorEstado[$estado] = ($ncPorEstado[$estado] ?? 0) + 1;

            $severidad = trim($r['severidad'] ?? '') ?: 'Sin dato';
            $ncPorSeveridad[$severidad] = ($ncPorSeveridad[$severidad] ?? 0) + 1;

            if ($estado === 'ABIERTA') {
                $ncAbiertas++;

                if (trim(mb_strtolower($r['responsable'] ?? '')) === trim(mb_strtolower($nombreUsuarioActual))) {
                    $misNc++;
                }
            }

            if ($estado === 'CERRADA') {
                $ncCerradas++;
            }
        }
    }
}

// ---------------- Guardias: 1 sola llamada a la API, deduplicada por recorridoId (la API trae 1 fila por punto de control) ----------------
$recorridosHoy = 0;
$recorridosPorDia = [];
$recorridosPorEstado = [];

if ($verRecorridos) {
    for ($i = 6; $i >= 0; $i--) {
        $recorridosPorDia[date('Y-m-d', strtotime("-{$i} days"))] = 0;
    }

    $respuestaRecorridos = ApiClient::get('recorridos');

    if ($respuestaRecorridos['ok'] && is_array($respuestaRecorridos['data'])) {
        $recorridosUnicos = [];

        foreach ($respuestaRecorridos['data'] as $r) {
            $id = $r['recorridoId'] ?? null;

            if ($id === null || isset($recorridosUnicos[$id])) {
                continue;
            }

            $recorridosUnicos[$id] = true;

            $fecha = substr($r['fechaInicio'] ?? '', 0, 10);
            $estado = strtoupper(trim($r['estado'] ?? '')) ?: 'SIN DATO';

            $recorridosPorEstado[$estado] = ($recorridosPorEstado[$estado] ?? 0) + 1;

            if ($fecha === $hoy) {
                $recorridosHoy++;
            }

            if (isset($recorridosPorDia[$fecha])) {
                $recorridosPorDia[$fecha]++;
            }
        }
    }
}

// ---------------- KPIs personalizados (solo módulos autorizados) ----------------
$kpis = [];

if ($verDesarrollo) {
    $kpis[] = ['id' => 'pendDesarrolloPendientes', 'valor' => null, 'titulo' => 'Solicitudes pendientes', 'desc' => 'Desarrollo Gráfico + Estructural', 'icono' => 'bi-hourglass-split', 'color' => '#f59e0b', 'url' => '/modules/formularios/desarrollo/'];
    $kpis[] = ['id' => 'pendDesarrolloUrgentes', 'valor' => null, 'titulo' => 'Urgentes (Gráfico)', 'desc' => 'Prioridad URGENTE', 'icono' => 'bi-exclamation-triangle-fill', 'color' => '#ef4444', 'url' => '/modules/formularios/desarrollo/admin/?prioridad=URGENTE'];
}

if ($verMejoraContinua) {
    $kpis[] = ['id' => null, 'valor' => $ncAbiertas, 'titulo' => 'No conformidades abiertas', 'desc' => 'Mejora Continua', 'icono' => 'bi-clipboard-x', 'color' => '#ef4444', 'url' => '/modules/datos/mejora-continua/?estado=ABIERTA'];

    if ($misNc > 0) {
        $kpis[] = ['id' => null, 'valor' => $misNc, 'titulo' => 'Mis no conformidades', 'desc' => 'Responsable: tú', 'icono' => 'bi-person-check-fill', 'color' => '#f59e0b', 'url' => '/modules/datos/mejora-continua/?estado=ABIERTA'];
    }
}

if ($verRecorridos) {
    $kpis[] = ['id' => null, 'valor' => $recorridosHoy, 'titulo' => 'Recorridos guardia hoy', 'desc' => 'Registros del día en curso', 'icono' => 'bi-shield-check', 'color' => '#2563eb', 'url' => "/modules/rrhh/guardias/registros/?fecha_desde={$hoy}&fecha_hasta={$hoy}"];
}

if ($verPilasCartulina) {
    // Conteo client-side (operacion-pendientes.js), misma razón que Desarrollo: API browser-direct.
    $kpis[] = ['id' => 'pendPilasCartulina', 'valor' => null, 'titulo' => 'Pilas pendientes de recepción', 'desc' => 'Pilas Cartulina Dimensionado', 'icono' => 'bi-layers-fill', 'color' => '#f59e0b', 'url' => '/modules/formularios/pilas-cartulina/recepcion/'];
}

// ---------------- Alertas ----------------
$alertas = [];

if ($verMejoraContinua && $misNc > 0) {
    $alertas[] = ['nivel' => 'atencion', 'texto' => "No conformidades abiertas asignadas a ti: {$misNc}", 'url' => '/modules/datos/mejora-continua/?estado=ABIERTA'];
}

// ---------------- Accesos rápidos: mismo registro que el menú lateral (config/aplicaciones.php) ----------------
$areas = aplicacionesVisibles();

$novedades = obtenerNovedadesActivas(5, $usuario);

// Acciones frecuentes: salen del mismo registro, ya filtradas por permiso. Máximo 8.
$accionesFrecuentes = [];
foreach ($areas as $app) {
    foreach ($app['acciones'] as $accion) {
        $accionesFrecuentes[] = $accion;
    }
}
$accionesFrecuentes = array_slice($accionesFrecuentes, 0, 8);

$meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
$dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
$fechaLarga = $dias[(int) date('w')] . ', ' . (int) date('j') . ' de ' . $meses[(int) date('n') - 1] . ' de ' . date('Y');
$rolEtiqueta = obtenerRolesCatalogo()[$usuario['rol']] ?? '';
$primerNombre = explode(' ', trim($nombreUsuarioActual))[0];
$hayGraficos = $verDesarrollo || $verMejoraContinua || $verRecorridos || $verMoldes;
?>

<link rel="stylesheet" href="/assets/css/formularios/admin-formularios.css?v=20261210">

<div class="ws-inicio">

    <header class="ws-cabecera">
        <div>
            <h1><?= htmlspecialchars($saludo) ?>, <?= htmlspecialchars($primerNombre) ?></h1>
            <p><?= htmlspecialchars($fechaLarga) ?><?= $rolEtiqueta !== '' ? ' · ' . htmlspecialchars($rolEtiqueta) : '' ?></p>
        </div>
    </header>

    <?php if (empty($areas)): ?>
        <div class="ws-vacio" data-recorrido="apps">
            <i class="bi bi-door-open"></i>
            <div>
                <strong>Tu cuenta está lista, pero aún no tienes módulos asignados.</strong>
                <p>Pide a Soporte TI el acceso a las herramientas de tu área. Mientras tanto puedes revisar las comunicaciones y tu perfil.</p>
            </div>
            <a class="btn-secondary" href="/modules/perfil/"><i class="bi bi-person-circle"></i> Mi perfil</a>
        </div>
    <?php endif; ?>

    <?php if (!empty($kpis)): ?>
    <section class="ws-seccion" data-recorrido="indicadores">
        <h2><i class="bi bi-bell"></i> Requiere tu atención</h2>
        <div class="ws-cues">
            <?php foreach ($kpis as $kpi): ?>
                <a class="ws-cue" style="--kpi-color:<?= htmlspecialchars($kpi['color']) ?>;" href="<?= htmlspecialchars($kpi['url']) ?>">
                    <span class="ws-cue-titulo"><?= htmlspecialchars($kpi['titulo']) ?></span>
                    <strong<?= $kpi['id'] ? ' id="' . htmlspecialchars($kpi['id']) . '"' : '' ?>><?= $kpi['valor'] !== null ? (int) $kpi['valor'] : '-' ?></strong>
                    <small><i class="bi <?= htmlspecialchars($kpi['icono']) ?>"></i><?= htmlspecialchars($kpi['desc']) ?></small>
                </a>
            <?php endforeach; ?>

            <?php if ($verDesarrollo): ?>
                <a class="ws-cue" id="cardMisPendientesDesarrollo" href="/modules/formularios/desarrollo/" style="--kpi-color:#2563eb; display:none;">
                    <span class="ws-cue-titulo">Mis solicitudes asignadas</span>
                    <strong id="misPendientesDesarrollo">-</strong>
                    <small><i class="bi bi-person-check-fill"></i>Editor asignado: tú</small>
                </a>
            <?php endif; ?>
        </div>
    </section>
    <?php endif; ?>

    <section class="ws-seccion" id="seccionAlertas" style="<?= empty($alertas) ? 'display:none;' : '' ?>">
        <div class="home-alerts" id="listaAlertas">
            <?php foreach ($alertas as $alerta): ?>
                <a class="home-alert home-alert-<?= htmlspecialchars($alerta['nivel']) ?>" href="<?= htmlspecialchars($alerta['url']) ?>">
                    <i class="bi bi-exclamation-circle-fill"></i>
                    <span><?= htmlspecialchars($alerta['texto']) ?></span>
                </a>
            <?php endforeach; ?>
        </div>
    </section>

    <?php if (!empty($areas)): ?>
    <section class="ws-seccion" data-recorrido="apps">
        <h2><i class="bi bi-grid"></i> Mis aplicaciones</h2>
        <div class="ws-apps">
            <?php foreach ($areas as $area): ?>
                <a class="ws-app" href="<?= htmlspecialchars($area['url']) ?>">
                    <span class="ws-app-icono"><i class="bi <?= htmlspecialchars($area['icono']) ?>"></i></span>
                    <span>
                        <strong><?= htmlspecialchars($area['titulo']) ?></strong>
                        <small><?= htmlspecialchars($area['descripcion']) ?></small>
                    </span>
                </a>
            <?php endforeach; ?>
        </div>
    </section>
    <?php endif; ?>

    <?php if (!empty($accionesFrecuentes)): ?>
    <section class="ws-seccion" data-recorrido="acciones">
        <h2><i class="bi bi-lightning-charge"></i> Acciones frecuentes</h2>
        <div class="ws-acciones">
            <?php foreach ($accionesFrecuentes as $accion): ?>
                <a class="ws-accion" href="<?= htmlspecialchars($accion['url']) ?>"<?= !empty($accion['externo']) ? ' target="_blank" rel="noopener"' : '' ?>>
                    <i class="bi <?= htmlspecialchars($accion['icono'] ?? 'bi-arrow-right-circle') ?>"></i>
                    <span><?= htmlspecialchars($accion['titulo']) ?></span>
                    <i class="bi <?= !empty($accion['externo']) ? 'bi-box-arrow-up-right' : 'bi-arrow-right-short' ?> ws-accion-flecha"></i>
                </a>
            <?php endforeach; ?>
        </div>
    </section>
    <?php endif; ?>

    <?php if ($hayGraficos): ?>
    <section class="ws-seccion" data-recorrido="resumen">
        <h2><i class="bi bi-bar-chart"></i> Resumen de mis módulos</h2>

        <?php if ($verDesarrollo): ?>
        <div class="home-modulo">
            <div class="home-modulo-header">
                <h3><i class="bi bi-palette-fill"></i> Desarrollo</h3>
                <a href="/modules/formularios/desarrollo/">Ver dashboard completo →</a>
            </div>
            <div class="dashboard-charts-grid">
                <div class="chart-card">
                    <h3>Estados (Gráfico)</h3>
                    <div id="homeChartDesarrolloEstados">Cargando...</div>
                </div>
                <div class="chart-card">
                    <h3>Solicitantes con más pendientes</h3>
                    <div id="homeChartDesarrolloSolicitantes">Cargando...</div>
                </div>
            </div>
        </div>
        <?php endif; ?>

        <?php if ($verMejoraContinua): ?>
        <div class="home-modulo">
            <div class="home-modulo-header">
                <h3><i class="bi bi-clipboard-check-fill"></i> Mejora Continua</h3>
                <a href="/modules/datos/mejora-continua/">Ver todas →</a>
            </div>
            <div class="dashboard-charts-grid">
                <div class="chart-card">
                    <h3>Estado de las no conformidades</h3>
                    <div id="homeChartNcEstado">Cargando...</div>
                </div>
                <div class="chart-card">
                    <h3>Severidad</h3>
                    <div id="homeChartNcSeveridad">Cargando...</div>
                </div>
            </div>
        </div>
        <?php endif; ?>

        <?php if ($verRecorridos): ?>
        <div class="home-modulo">
            <div class="home-modulo-header">
                <h3><i class="bi bi-shield-check"></i> Guardias</h3>
                <a href="/modules/rrhh/guardias/registros/">Ver registros →</a>
            </div>
            <div class="dashboard-charts-grid">
                <div class="chart-card">
                    <h3>Estado de los recorridos</h3>
                    <div id="homeChartRecorridosEstado">Cargando...</div>
                </div>
                <div class="chart-card">
                    <h3>Recorridos — últimos 7 días</h3>
                    <div id="homeChartRecorridos7d">Cargando...</div>
                </div>
            </div>
        </div>
        <?php endif; ?>

        <?php if ($verMoldes): ?>
        <div class="home-modulo">
            <div class="home-modulo-header">
                <h3><i class="bi bi-box-seam"></i> Moldes</h3>
                <a href="/modules/planificacion/moldes/">Ver módulo →</a>
            </div>
            <div class="admin-kpi-grid">
                <?php if ($verCpmPrm): ?>
                    <div class="admin-kpi-card"><span>Perfiles</span><strong id="homeMoldesPerfiles">-</strong></div>
                    <div class="admin-kpi-card"><span>Moldes (CPM)</span><strong id="homeMoldesCpm">-</strong></div>
                <?php endif; ?>
                <?php if ($verControlMoldes): ?>
                    <div class="admin-kpi-card"><span>Control de Moldes</span><strong id="homeMoldesControl">-</strong></div>
                <?php endif; ?>
                <?php if ($verStockMoldes): ?>
                    <div class="admin-kpi-card"><span>Stock de Moldes</span><strong id="homeMoldesStock">-</strong></div>
                <?php endif; ?>
            </div>
        </div>
        <?php endif; ?>

    </section>
    <?php endif; ?>

    <div class="ws-dos-columnas ws-seccion">
        <section class="ws-panel" data-recorrido="comunicados">
            <header><i class="bi bi-megaphone"></i> Comunicaciones</header>
            <?php if (!empty($novedades)): ?>
                <ul class="ws-lista">
                    <?php foreach ($novedades as $novedad):
                        $cuerpo = $novedad['cuerpo'];
                        $esLarga = mb_strlen($cuerpo) > 220;
                        $preview = $esLarga ? mb_substr($cuerpo, 0, 220) . '…' : $cuerpo;
                        $resto = $esLarga ? mb_substr($cuerpo, 220) : '';
                    ?>
                        <li>
                            <div>
                                <strong><?= htmlspecialchars($novedad['titulo']) ?></strong>
                                <p><?= nl2br(htmlspecialchars($preview)) ?></p>
                                <?php if ($esLarga): ?>
                                    <details>
                                        <summary>Leer más</summary>
                                        <p><?= nl2br(htmlspecialchars($resto)) ?></p>
                                    </details>
                                <?php endif; ?>
                            </div>
                            <span class="ws-lista-meta">
                                <?= htmlspecialchars(date('d-m-Y', strtotime($novedad['creado_en']))) ?>
                                <?php if (!empty($novedad['autor'])): ?><br><?= htmlspecialchars($novedad['autor']) ?><?php endif; ?>
                            </span>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php else: ?>
                <p class="ws-panel-vacio"><i class="bi bi-megaphone"></i> No hay comunicaciones vigentes.</p>
            <?php endif; ?>
        </section>

        <section class="ws-panel">
            <header><i class="bi bi-life-preserver"></i> Soporte y ayuda</header>
            <div class="ws-panel-cuerpo">
                <p>¿Necesitas acceso a otro módulo o tienes un problema con el portal? Contacta a Soporte TI.</p>
                <div class="ws-panel-botones">
                    <button type="button" class="btn-secondary" id="wsVerNovedades" hidden><i class="bi bi-stars"></i> Novedades y recorrido</button>
                    <a class="btn-secondary" href="/modules/perfil/"><i class="bi bi-person-circle"></i> Mi perfil</a>
                </div>
            </div>
        </section>
    </div>

</div>

<script>
    window.API_FORMULARIOS = '<?= htmlspecialchars(API_FORMULARIOS) ?>';
    window.currentUserNombre = <?= json_encode($nombreUsuarioActual) ?>;
    window.homeVerDesarrollo = <?= $verDesarrollo ? 'true' : 'false' ?>;
    window.homeVerMoldesCpmPrm = <?= $verCpmPrm ? 'true' : 'false' ?>;
    window.homeVerControlMoldes = <?= $verControlMoldes ? 'true' : 'false' ?>;
    window.homeVerStockMoldes = <?= $verStockMoldes ? 'true' : 'false' ?>;
    window.homeVerPilasCartulina = <?= $verPilasCartulina ? 'true' : 'false' ?>;
    window.homeNcPorEstado = <?= json_encode($ncPorEstado) ?>;
    window.homeNcPorSeveridad = <?= json_encode($ncPorSeveridad) ?>;
    window.homeRecorridosPorEstado = <?= json_encode($recorridosPorEstado) ?>;
    window.homeRecorridosDias = <?= json_encode(array_keys($recorridosPorDia)) ?>;
    window.homeRecorridosValores = <?= json_encode(array_values($recorridosPorDia)) ?>;
</script>
<script src="/assets/js/dashboard-charts.js"></script>
<script src="/assets/js/operacion-pendientes.js"></script>

<?php
// Aviso de novedades de la versión: solo los puntos de módulos a los que el usuario tiene acceso.
$novedadesVersion = [];
$configNovedades = @include $_SERVER['DOCUMENT_ROOT'] . '/config/novedades_version.php';
if (is_array($configNovedades) && !empty($configNovedades['id'])) {
    $slidesVisibles = [];
    foreach (array_slice($configNovedades['slides'] ?? [], 0, 3) as $slide) {
        $puntos = [];
        foreach ($slide['puntos'] ?? [] as $punto) {
            if (empty($punto['modulo']) || hasModuleAccess($punto['modulo'])) {
                $puntos[] = (string) $punto['t'];
            }
        }
        if ($puntos) {
            $slidesVisibles[] = ['titulo' => (string) $slide['titulo'], 'icono' => (string) ($slide['icono'] ?? ''), 'puntos' => $puntos];
        }
    }
    if ($slidesVisibles) {
        $pasosRecorrido = [];
        foreach ($configNovedades['recorrido'] ?? [] as $paso) {
            if (empty($paso['modulo']) || hasModuleAccess($paso['modulo'])) {
                $pasosRecorrido[] = ['selector' => (string) $paso['selector'], 'titulo' => (string) $paso['titulo'], 'texto' => (string) $paso['t']];
            }
        }
        $novedadesVersion = ['id' => (string) $configNovedades['id'], 'userId' => (int) ($usuario['id'] ?? 0), 'slides' => $slidesVisibles, 'recorrido' => $pasosRecorrido];
    }
}
?>
<?php if ($novedadesVersion): ?>
<script>window.wsNovedades = <?= json_encode($novedadesVersion, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?>;</script>
<script src="/assets/js/recorrido.js?v=20261210"></script>
<script src="/assets/js/novedades-modal.js?v=20261210"></script>
<?php endif; ?>

<?php
$contenido = ob_get_clean();

include '../../layouts/app.php';
?>
