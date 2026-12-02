<?php
// Control de Insumos - catalogo SAP para el formulario PUBLICO (sin login, sin sesion PHP).
//   GET  ?accion=buscar&empresa=&texto=        hasta 20 articulos SAP vigentes (codigo, descripcion, unidad). Sin pliegos.
//   POST ?accion=referencia  {empresa,codigo}  referencia local del articulo para guardar una captura: {insumoId, unidad}
// Solo devuelve codigo, descripcion y unidad: nunca stock, costos ni datos administrativos. SAP se lee solo por apifaret
// desde el servidor; los datos que se guardan salen de SAP, no del navegador. Limite por IP y cache corta en data/.
require_once dirname(__DIR__) . '/_firma.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/services/ApiFaretClient.php';

const INS_PUB_DIR = '/data/insumos_publico';
const INS_PUB_CACHE_SEG = 600;
const INS_PUB_MAX_RESULTADOS = 20;
const INS_PUB_GRUPOS_EXCLUIDOS = ['PLIEGOS'];   // nombre del grupo SAP (los codigos difieren entre empresas)
const INS_PUB_USUARIO = 'formulario-publico';

header('X-Robots-Tag: noindex');

function insPubDir(string $sub = ''): string
{
    $dir = $_SERVER['DOCUMENT_ROOT'] . INS_PUB_DIR . ($sub !== '' ? '/' . $sub : '');
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        error_log('[insumos/captura] no se pudo crear ' . $dir);
        insFallar(503, 'El servicio no está disponible. Inténtalo más tarde.');
    }
    return $dir;
}

/** Ventana fija por IP y accion. Varios operadores pueden compartir IP: los limites son holgados. */
function insPubLimite(string $accion, int $maximo, int $ventanaSeg): void
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '?');
    $ventana = intdiv(time(), $ventanaSeg);
    $dir = insPubDir('limite');
    $archivo = $dir . '/' . hash('sha256', $ip . '|' . $accion) . '.txt';

    $f = @fopen($archivo, 'c+');
    if ($f === false) {
        return;   // sin archivo no se bloquea el formulario; Formularios.Api tiene su propio limite al guardar
    }
    flock($f, LOCK_EX);
    [$v, $n] = array_map('intval', explode(':', (string) stream_get_contents($f)) + [0, 0]);
    $n = $v === $ventana ? $n + 1 : 1;
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, $ventana . ':' . $n);
    flock($f, LOCK_UN);
    fclose($f);

    if (random_int(1, 200) === 1) {
        foreach (glob($dir . '/*.txt') ?: [] as $viejo) {
            if (filemtime($viejo) < time() - 3600) {
                @unlink($viejo);
            }
        }
    }
    if ($n > $maximo) {
        insFallar(429, 'Demasiadas consultas seguidas desde esta red. Espera un minuto e inténtalo de nuevo.');
    }
}

function insPubExcluido(?string $grupoNombre): bool
{
    return in_array(insNormalizarNombre($grupoNombre), INS_PUB_GRUPOS_EXCLUIDOS, true);
}

$accion = $_GET['accion'] ?? '';
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($accion === 'buscar' && $metodo === 'GET') {
    $empresa = insEmpresa($_GET['empresa'] ?? '');
    $texto = trim(preg_replace('/\s+/u', ' ', (string) ($_GET['texto'] ?? '')));
    if (mb_strlen($texto) < 3 || mb_strlen($texto) > 40) {
        insFallar(400, 'Escribe al menos 3 caracteres.');
    }
    insPubLimite('buscar', 120, 60);

    $clave = hash('sha256', $empresa . '|' . mb_strtolower($texto));
    $cache = insPubDir('cache') . '/' . $clave . '.json';
    if (is_file($cache) && filemtime($cache) > time() - INS_PUB_CACHE_SEG) {
        $guardado = file_get_contents($cache);
        if ($guardado !== false) {
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store');
            header('X-Content-Type-Options: nosniff');
            echo $guardado;
            exit;
        }
    }

    // Se pide mas de lo que se muestra porque los pliegos y los no vigentes se descartan despues.
    $r = ApiFaretClient::get('articulos/buscar?texto=' . rawurlencode($texto) . '&pagina=1&porPagina=60', $empresa);
    if (!$r['ok']) {
        error_log('[insumos/captura] apifaret: ' . ApiFaretClient::mensajeError($r));
        insFallar(502, 'SAP no está disponible en este momento. Inténtalo en unos minutos.');
    }
    $items = [];
    foreach (($r['data']['data'] ?? []) as $a) {
        if (!($a['vigente'] ?? false) || insPubExcluido($a['grupoNombre'] ?? null)) {
            continue;
        }
        $items[] = [
            'codigo' => (string) ($a['itemCode'] ?? ''),
            'descripcion' => (string) ($a['itemName'] ?? ''),
            'unidad' => (string) ($a['unidad'] ?? ''),
        ];
        if (count($items) >= INS_PUB_MAX_RESULTADOS) {
            break;
        }
    }
    $json = json_encode(['items' => $items, 'hayMas' => count($items) >= INS_PUB_MAX_RESULTADOS], JSON_UNESCAPED_UNICODE);
    @file_put_contents($cache, $json, LOCK_EX);
    if (random_int(1, 100) === 1) {
        foreach (glob(dirname($cache) . '/*.json') ?: [] as $viejo) {
            if (filemtime($viejo) < time() - INS_PUB_CACHE_SEG) {
                @unlink($viejo);
            }
        }
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo $json;
    exit;
}

if ($accion === 'referencia' && $metodo === 'POST') {
    insExigirMismoOrigen();
    insPubLimite('referencia', 60, 600);

    $entrada = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
    if (!is_array($entrada)) {
        insFallar(400, 'Solicitud no válida.');
    }
    $empresa = insEmpresa($entrada['empresa'] ?? '');
    $codigo = trim((string) ($entrada['codigo'] ?? ''));
    if (!preg_match('#^[A-Za-z0-9_\-.]{1,50}$#', $codigo)) {
        insFallar(400, 'Selecciona el insumo.');
    }

    // Los datos del articulo salen de SAP, no del navegador.
    $r = ApiFaretClient::get('articulos/' . rawurlencode($codigo), $empresa);
    if (!$r['ok'] && ($r['status'] ?? 0) !== 404) {
        error_log('[insumos/captura] apifaret: ' . ApiFaretClient::mensajeError($r));
        insFallar(502, 'SAP no está disponible en este momento. Inténtalo en unos minutos.');
    }
    $a = $r['ok'] ? ($r['data']['data'][0] ?? null) : null;
    if ($a === null || strcasecmp((string) ($a['itemCode'] ?? ''), $codigo) !== 0 || !($a['vigente'] ?? false)
        || insPubExcluido($a['grupoNombre'] ?? null)) {
        insFallar(404, 'Ese insumo no está disponible. Búscalo de nuevo.');
    }

    $cuerpo = json_encode([
        'empresa' => $empresa,
        'itemCode' => (string) $a['itemCode'],
        'descripcion' => (string) ($a['itemName'] ?? ''),
        'grupoNombre' => $a['grupoNombre'] ?? null,
        'grupoCodigo' => is_numeric($a['grupoCodigo'] ?? null) ? (int) $a['grupoCodigo'] : null,
        'unidad' => $a['unidad'] ?? null,
    ], JSON_UNESCAPED_UNICODE);
    $res = insLlamarApi('POST', 'insumos/referencia', '', $cuerpo, INS_PUB_USUARIO, 'gestionar');
    if ($res['status'] !== 200) {
        $mensaje = $res['status'] === 409 ? trim($res['cuerpo']) : 'No se pudo preparar el registro. Inténtalo de nuevo.';
        insFallar($res['status'] === 409 ? 409 : 502, $mensaje !== '' ? mb_substr($mensaje, 0, 200) : 'No disponible.');
    }
    $insumo = json_decode($res['cuerpo'], true);
    insJson(['insumoId' => (int) ($insumo['id'] ?? 0), 'unidad' => (string) ($insumo['unidad'] ?? '')]);
}

insFallar(404, 'No encontrado.');
