<?php
// Control de Insumos - lectura de SAP SOLO por apifaret (Service Layer, solo lectura), desde el servidor.
// La API key de apifaret nunca llega al navegador. Ninguna accion escribe en SAP ni crea insumos.
//   GET ?accion=grupos&empresa=                                    grupos de articulos reales de SAP
//   GET ?accion=listar&empresa=&grupo=&texto=&conStock=&pagina=     20 articulos del grupo con stock SAP por bodega,
//                                                                   cruzados con los consumos registrados en Workspace
//   GET ?accion=stock&empresa=&item=                                stock por bodega y ubicacion de un articulo
require_once __DIR__ . '/_api.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/services/ApiFaretClient.php';

const INS_POR_PAGINA = 20;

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
if ($metodo !== 'GET') {
    insFallar(405, 'Método no permitido.');
}

if ($accion === 'grupos') {
    insExigirSesion(false);
    $empresa = insEmpresa($_GET['empresa'] ?? '');
    $r = ApiFaretClient::get('articulos/grupos', $empresa);
    if (!$r['ok']) {
        insSapError($r);
    }
    $grupos = [];
    foreach (($r['data']['data'] ?? []) as $g) {
        $grupos[] = ['codigo' => (string) ($g['codigo'] ?? ''), 'nombre' => (string) ($g['nombre'] ?? '')];
    }
    insJson(['grupos' => $grupos]);
}

if ($accion === 'listar') {
    [$usuario, $nivel] = insExigirSesion(false);
    $empresa = insEmpresa($_GET['empresa'] ?? '');
    $grupo = trim((string) ($_GET['grupo'] ?? ''));
    $texto = trim((string) ($_GET['texto'] ?? ''));
    $pagina = (int) ($_GET['pagina'] ?? 1);
    $conStock = ($_GET['conStock'] ?? '') === '1';
    if (!preg_match('#^[1-9][0-9]{0,4}$#', $grupo)) {
        insFallar(400, 'Selecciona un grupo.');
    }
    if ($texto !== '' && (mb_strlen($texto) < 3 || mb_strlen($texto) > 60)) {
        insFallar(400, 'La búsqueda debe tener entre 3 y 60 caracteres.');
    }
    if ($pagina < 1 || $pagina > 40) {
        insFallar(400, 'Página fuera de rango: acota la búsqueda.');
    }

    $consulta = 'articulos/por-grupo?grupo=' . $grupo . '&pagina=' . $pagina . '&porPagina=' . INS_POR_PAGINA
        . ($texto !== '' ? '&texto=' . rawurlencode($texto) : '') . ($conStock ? '&conStock=true' : '');
    $r = ApiFaretClient::get($consulta, $empresa);
    if (!$r['ok']) {
        insSapError($r);
    }
    $consultadoEn = date('c');
    $articulos = $r['data']['data'] ?? [];

    // Consumos registrados en Workspace para los articulos de esta pagina (una llamada firmada, solo lectura).
    $consumos = [];
    $codigos = array_values(array_filter(array_map(fn($a) => (string) ($a['itemCode'] ?? ''), $articulos),
        fn($c) => preg_match('#^[A-Za-z0-9_\-./]{1,50}$#', $c) === 1));
    if ($codigos) {
        $q = http_build_query(['empresa' => $empresa, 'codigos' => implode(',', $codigos)], '', '&', PHP_QUERY_RFC3986);
        $res = insLlamarApi('GET', 'insumos/resumen', $q, '', (string) $usuario['username'], $nivel);
        if ($res['status'] !== 200) {
            insFallar(502, 'No se pudieron leer los consumos registrados en Workspace.');
        }
        foreach ((json_decode($res['cuerpo'], true) ?: []) as $c) {
            $consumos[strtoupper((string) $c['itemCode'])] = $c;
        }
    }

    $items = [];
    foreach ($articulos as $a) {
        $codigo = (string) ($a['itemCode'] ?? '');
        $c = $consumos[strtoupper($codigo)] ?? null;
        $sinCantidades = !is_array($a['porAlmacen'] ?? null);

        // Una fila por bodega con stock o consumos: preliminar = stock SAP - consumos aun no contabilizados en SAP.
        $bodegas = [];
        foreach (($a['porAlmacen'] ?? []) as $b) {
            $fisico = (float) ($b['fisico'] ?? 0);
            $comprometido = (float) ($b['comprometido'] ?? 0);
            if ($fisico == 0 && $comprometido == 0) {
                continue;
            }
            $bodegas[(string) $b['almacen']] = ['bodega' => (string) $b['almacen'], 'stockSap' => $fisico, 'comprometido' => $comprometido,
                'registrados' => 0.0, 'pendientesSap' => 0.0];
        }
        foreach (($c['bodegas'] ?? []) as $b) {
            $k = (string) $b['bodega'];
            $bodegas[$k] ??= ['bodega' => $k, 'stockSap' => 0.0, 'comprometido' => 0.0, 'registrados' => 0.0, 'pendientesSap' => 0.0];
            $bodegas[$k]['registrados'] = (float) $b['registrados'];
            $bodegas[$k]['pendientesSap'] = (float) $b['pendientesSap'];
        }
        ksort($bodegas, SORT_NATURAL);
        foreach ($bodegas as &$b) {
            $b['preliminar'] = $sinCantidades ? null : round($b['stockSap'] - $b['pendientesSap'], 6);
        }
        unset($b);

        $items[] = [
            'itemCode' => $codigo,
            'itemName' => (string) ($a['itemName'] ?? ''),
            'unidad' => (string) ($a['unidad'] ?? ''),
            'grupoCodigo' => (string) ($a['grupoCodigo'] ?? ''),
            'sinCantidades' => $sinCantidades,
            'bodegas' => array_values($bodegas),
            'capturasPorAprobar' => (int) ($c['capturasPorAprobar'] ?? 0),
            'cantidadPorAprobar' => (float) ($c['cantidadPorAprobar'] ?? 0),
            'ultimoConsumo' => $c['ultimoConsumo'] ?? null,
            'insumoId' => $c['insumoId'] ?? null,
        ];
    }

    insJson([
        'items' => $items,
        'pagina' => $pagina,
        'porPagina' => INS_POR_PAGINA,
        'hayMas' => (bool) ($r['data']['paginacion']['hayMas'] ?? false),
        'consultadoEn' => $consultadoEn,
    ]);
}

if ($accion === 'stock') {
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

insFallar(404, 'No encontrado.');
