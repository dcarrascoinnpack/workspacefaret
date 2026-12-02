<?php
// Control de Insumos - lectura de SAP SOLO por apifaret (Service Layer, solo lectura), desde el servidor.
// La API key de apifaret nunca llega al navegador. Ninguna accion escribe en SAP.
//   GET  ?accion=buscar&empresa=&texto=&grupo=   articulos por codigo o descripcion (con o sin stock)
//   GET  ?accion=stock&empresa=&item=            stock por bodega y ubicacion
//   POST ?accion=agregar  {empresa,itemCode,familia}  agrega el articulo al control con los datos que dice SAP (gestionar)
require_once __DIR__ . '/_api.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/services/ApiFaretClient.php';

const INS_EMPRESAS = ['FARET', 'INNPACK'];
const INS_GRUPOS = ['INSUMOS', 'SEMIELABORADOS', 'TERMINADOS', 'PAPELES', 'OTRO'];

function insJson($datos, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Mismo criterio que InsumosService.GrupoTipo (los codigos de grupo SAP difieren entre empresas). */
function insGrupoTipo(?string $nombre): string
{
    $n = strtoupper(trim(strtr((string) $nombre, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'Á' => 'A', 'É' => 'E', 'Í' => 'I', 'Ó' => 'O', 'Ú' => 'U'])));
    return in_array($n, ['INSUMOS', 'SEMIELABORADOS', 'TERMINADOS', 'PAPELES'], true) ? $n : 'OTRO';
}

function insEmpresa(?string $valor): string
{
    $e = strtoupper(trim((string) $valor));
    if (!in_array($e, INS_EMPRESAS, true)) {
        insFallar(400, 'Empresa no válida.');
    }
    return $e;
}

function insItemCode(?string $valor): string
{
    $c = trim((string) $valor);
    if (!preg_match('#^[A-Za-z0-9_\-.]{1,50}$#', $c)) {
        insFallar(400, 'Código de artículo no válido.');
    }
    return $c;
}

function insSapError(array $respuesta): void
{
    insFallar(502, ApiFaretClient::mensajeError($respuesta));
}

$accion = $_GET['accion'] ?? '';
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($accion === 'buscar' && $metodo === 'GET') {
    insExigirSesion(false);
    $empresa = insEmpresa($_GET['empresa'] ?? '');
    $texto = trim((string) ($_GET['texto'] ?? ''));
    $grupo = strtoupper(trim((string) ($_GET['grupo'] ?? '')));
    if (mb_strlen($texto) < 2 || mb_strlen($texto) > 60) {
        insFallar(400, 'Escribe al menos 2 caracteres.');
    }
    if ($grupo !== '' && !in_array($grupo, INS_GRUPOS, true)) {
        insFallar(400, 'Grupo no válido.');
    }

    $r = ApiFaretClient::get('articulos/buscar?texto=' . rawurlencode($texto) . '&pagina=1&porPagina=100', $empresa);
    if (!$r['ok']) {
        insSapError($r);
    }

    $items = [];
    foreach (($r['data']['data'] ?? []) as $a) {
        $tipo = insGrupoTipo($a['grupoNombre'] ?? null);
        if ($grupo !== '' && $tipo !== $grupo) {
            continue;
        }
        $items[] = [
            'itemCode' => (string) ($a['itemCode'] ?? ''),
            'itemName' => (string) ($a['itemName'] ?? ''),
            'grupoCodigo' => $a['grupoCodigo'] ?? null,
            'grupoNombre' => $a['grupoNombre'] ?? null,
            'grupoTipo' => $tipo,
            'unidad' => $a['unidad'] ?? null,
            'vigente' => (bool) ($a['vigente'] ?? true),
        ];
    }
    insJson([
        'items' => $items,
        'hayMas' => (bool) ($r['data']['paginacion']['hayMas'] ?? false),
        'totalDisponible' => (int) ($r['data']['paginacion']['totalDisponible'] ?? count($items)),
    ]);
}

if ($accion === 'stock' && $metodo === 'GET') {
    insExigirSesion(false);
    $empresa = insEmpresa($_GET['empresa'] ?? '');
    $item = insItemCode($_GET['item'] ?? '');

    $r = ApiFaretClient::get('articulos/' . rawurlencode($item) . '/stock', $empresa);
    if (!$r['ok']) {
        insSapError($r);
    }
    $d = $r['data']['data'][0] ?? null;
    if ($d === null) {
        insFallar(404, 'El artículo no existe en SAP para esa empresa.');
    }

    $almacenes = [];
    foreach (($d['porAlmacen'] ?? []) as $a) {
        $almacenes[] = [
            'bodega' => (string) ($a['almacen'] ?? ''),
            'enStock' => (float) ($a['disponible'] ?? 0),
            'comprometido' => (float) ($a['comprometido'] ?? 0),
        ];
    }
    $ubicaciones = [];
    foreach (($d['porBin'] ?? []) as $b) {
        $ubicaciones[] = [
            'bodega' => (string) ($b['almacen'] ?? ''),
            'ubicacion' => (string) ($b['bin'] ?? ''),
            'cantidad' => (float) ($b['cantidad'] ?? 0),
        ];
    }
    insJson([
        'itemCode' => (string) ($d['itemCode'] ?? $item),
        'itemName' => (string) ($d['itemName'] ?? ''),
        'stockTotal' => (float) ($d['stockTotal'] ?? 0),
        'bodegas' => $almacenes,
        'ubicaciones' => $ubicaciones,
        'consultadoEn' => date('c'),
    ]);
}

if ($accion === 'agregar' && $metodo === 'POST') {
    [$usuario, $nivel] = insExigirSesion(true);
    insExigirMismoOrigen();

    $entrada = json_decode((string) file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($entrada)) {
        insFallar(400, 'Solicitud no válida.');
    }
    $empresa = insEmpresa($entrada['empresa'] ?? '');
    $item = insItemCode($entrada['itemCode'] ?? '');
    $familia = trim((string) ($entrada['familia'] ?? ''));
    if (mb_strlen($familia) > 100) {
        insFallar(400, 'La familia es demasiado larga.');
    }

    // Los datos del articulo salen de SAP, no del navegador.
    $r = ApiFaretClient::get('articulos/' . rawurlencode($item), $empresa);
    if (!$r['ok']) {
        if (($r['status'] ?? 0) === 404) {
            insFallar(404, 'El artículo no existe en SAP para esa empresa.');
        }
        insSapError($r);
    }
    $a = $r['data']['data'][0] ?? null;
    if ($a === null || ($a['itemCode'] ?? '') !== $item) {
        insFallar(404, 'El artículo no existe en SAP para esa empresa.');
    }

    $cuerpo = json_encode([
        'empresa' => $empresa,
        'itemCode' => $item,
        'descripcion' => (string) ($a['itemName'] ?? ''),
        'grupoNombre' => $a['grupoNombre'] ?? null,
        'grupoCodigo' => is_numeric($a['grupoCodigo'] ?? null) ? (int) $a['grupoCodigo'] : null,
        'familia' => $familia !== '' ? $familia : null,
        'unidad' => $a['unidad'] ?? null,
    ], JSON_UNESCAPED_UNICODE);

    insResponder(insLlamarApi('POST', 'insumos', '', $cuerpo, (string) $usuario['username'], $nivel));
}

insFallar(404, 'No encontrado.');
