<?php
// Puerta administrativa de Control de Insumos hacia Formularios.Api (SOLO rutas de api/insumos, no es un proxy general).
// Valida aqui sesion y permiso "insumos" (ver para consultar, gestionar para escribir) y firma la llamada (ver _api.php).
// El alta de insumos NO pasa por aqui: la hace sap.php, que toma los datos del articulo desde SAP en el servidor.
require_once __DIR__ . '/_api.php';

// [metodo, patron de la ruta relativa a api/insumos, nivel minimo]. Todo lo demas se rechaza.
$rutas = [
    ['GET', '#^(insumos|capturas|salidas|stock|conciliaciones|historial)$#', 'ver'],
    ['POST', '#^(salidas|stock/inicial|stock/ajustes|conciliaciones|capturas/\d+/(aprobar|rechazar)|salidas/\d+/(anular|contabilizada))$#', 'gestionar'],
    ['PUT', '#^(insumos/\d+|capturas/\d+|salidas/\d+)$#', 'gestionar'],
];

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
// IIS en .70 responde 405 a PUT hacia PHP: el navegador envia POST + X-HTTP-Method-Override: PUT y aqui se restituye.
if ($metodo === 'POST' && ($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'] ?? '') === 'PUT') {
    $metodo = 'PUT';
}

$ruta = $_GET['r'] ?? '';
if (!is_string($ruta) || strlen($ruta) > 60) {
    insFallar(404, 'No encontrado.');
}

$nivelRequerido = null;
foreach ($rutas as [$m, $patron, $nivelRuta]) {
    if ($m === $metodo && preg_match($patron, $ruta)) {
        $nivelRequerido = $nivelRuta;
        break;
    }
}
if ($nivelRequerido === null) {
    insFallar(404, 'No encontrado.');
}

// Filtros reenviados: sin la clave 'r', codificados RFC 3986 (espacios como %20) y con alfabeto restringido.
$params = $_GET;
unset($params['r']);
foreach ($params as $valor) {
    if (!is_string($valor)) {
        insFallar(400, 'Parámetros inválidos.');
    }
}
$query = http_build_query($params, '', '&', PHP_QUERY_RFC3986);
if (strlen($query) > 512 || !preg_match('#^[A-Za-z0-9=&%._\-~]*$#', $query)) {
    insFallar(400, 'Parámetros inválidos.');
}

[$usuario, $nivel] = insExigirSesion($nivelRequerido === 'gestionar');

if ($metodo !== 'GET') {
    insExigirMismoOrigen();
}

$cuerpo = '';
if ($metodo === 'POST' || $metodo === 'PUT') {
    $cuerpo = file_get_contents('php://input', false, null, 0, INS_MAX_CUERPO + 1);
    if ($cuerpo === false || strlen($cuerpo) > INS_MAX_CUERPO) {
        insFallar(413, 'La solicitud es demasiado grande.');
    }
}

insResponder(insLlamarApi($metodo, $ruta, $query, $cuerpo, (string) $usuario['username'], $nivel));
