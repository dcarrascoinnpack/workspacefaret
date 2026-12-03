<?php

// Etiquetas SAP: proxy JSON server-side hacia apifaret (GET /api/etiquetas/pre-ingreso).
// La API key de apifaret queda solo en el servidor (ApiFaretClient); el navegador nunca la ve.
// SOLO LECTURA: SAP no se modifica. Devuelve solo los campos que imprime la etiqueta.

require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('etiquetas_sap');

require_once $_SERVER['DOCUMENT_ROOT'] . '/services/ApiFaretClient.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function etiquetasResponder(int $status, array $cuerpo): void
{
    http_response_code($status);
    echo json_encode($cuerpo, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    etiquetasResponder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$tipo = $_GET['tipo'] ?? '';
$valor = trim((string) ($_GET['valor'] ?? ''));

// Mismas reglas que apifaret: se rechaza antes de llamar.
if ($tipo === 'preingreso') {
    if (!preg_match('/^[1-9][0-9]{0,8}$/', $valor)) {
        etiquetasResponder(400, ['ok' => false, 'mensaje' => 'El número de pre-ingreso debe ser numérico.']);
    }
    $endpoint = 'etiquetas/pre-ingreso?numero=' . $valor;
} elseif ($tipo === 'lote') {
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/', $valor)) {
        etiquetasResponder(400, ['ok' => false, 'mensaje' => 'El lote solo admite letras, números, punto, guion y guion bajo (máximo 36).']);
    }
    $endpoint = 'etiquetas/pre-ingreso?lote=' . rawurlencode($valor);
} else {
    etiquetasResponder(400, ['ok' => false, 'mensaje' => 'Indica si buscas un lote o un pre-ingreso.']);
}

$respuesta = ApiFaretClient::get($endpoint);
$cuerpo = is_array($respuesta['data'] ?? null) ? $respuesta['data'] : null;
$filas = is_array($cuerpo['data'] ?? null) ? $cuerpo['data'] : null;

// Sin datos utilizables: error de conexión, rechazo de apifaret o SAP caído.
if ($filas === null) {
    $mensaje = $respuesta['status'] === 400
        ? 'SAP rechazó el valor buscado. Revisa el número e intenta de nuevo.'
        : ($respuesta['status'] === 403 || $respuesta['status'] === 401
            ? 'El portal no tiene permiso para leer etiquetas en SAP. Avisa a TI.'
            : ApiFaretClient::mensajeError($respuesta));
    etiquetasResponder(502, ['ok' => false, 'mensaje' => $mensaje]);
}

$campos = ['preIngreso', 'linea', 'empresa', 'lote', 'ordenCompra', 'proveedor', 'categoria', 'articulo', 'descripcion',
    'cantidad', 'unidad', 'fecha', 'atributo1', 'atributo2', 'atributo3'];
$etiquetas = [];
foreach ($filas as $fila) {
    if (!is_array($fila)) {
        continue;
    }
    $e = [];
    foreach ($campos as $c) {
        $e[$c] = $fila[$c] ?? null;
    }
    $etiquetas[] = $e;
}

// Con datos pero con avisos (por ejemplo, una unidad que no se pudo leer): se entregan y se avisa.
$aviso = null;
if (!$respuesta['ok']) {
    $aviso = ApiFaretClient::mensajeError($respuesta);
}
if (!empty($cuerpo['truncado'])) {
    $aviso = trim(($aviso ?? '') . ' Se muestran solo las primeras coincidencias del lote.');
}

etiquetasResponder(200, ['ok' => true, 'etiquetas' => $etiquetas, 'aviso' => $aviso]);
