<?php
// Control de Insumos - llamadas firmadas (HMAC) a Formularios.Api (api/insumos/*), SIN sesion PHP.
// Lo usan _api.php (paneles con login) y captura/catalogo.php (formulario publico). La clave compartida Workspace <-> API
// (la misma de Extintores, config/secrets.php) nunca llega al navegador; la API vuelve a verificar firma, ruta y nivel.
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

require_once $_SERVER['DOCUMENT_ROOT'] . '/config/api.php';

$insSecretsPath = $_SERVER['DOCUMENT_ROOT'] . '/config/secrets.php';
if (file_exists($insSecretsPath)) {
    require_once $insSecretsPath;
}

const INS_EMPRESAS = ['FARET', 'INNPACK'];

function insFallar(int $status, string $mensaje): void
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo $mensaje;
    exit;
}

function insJson($datos, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

function insEmpresa(?string $valor): string
{
    $e = strtoupper(trim((string) $valor));
    if (!in_array($e, INS_EMPRESAS, true)) {
        insFallar(400, 'Empresa no válida.');
    }
    return $e;
}

/** Mismo criterio que InsumosService.GrupoTipo (los codigos de grupo SAP difieren entre empresas). */
function insNormalizarNombre(?string $nombre): string
{
    return strtoupper(trim(strtr((string) $nombre, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'Á' => 'A', 'É' => 'E', 'Í' => 'I', 'Ó' => 'O', 'Ú' => 'U'])));
}

/** CSRF para escrituras: el navegador same-origin siempre envia Origin o Referer propios. */
function insExigirMismoOrigen(): void
{
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    $fuente = ($_SERVER['HTTP_ORIGIN'] ?? '') !== '' ? $_SERVER['HTTP_ORIGIN'] : ($_SERVER['HTTP_REFERER'] ?? '');
    $hostOrigen = $fuente !== '' ? parse_url($fuente, PHP_URL_HOST) : null;
    $puertoOrigen = $fuente !== '' ? parse_url($fuente, PHP_URL_PORT) : null;
    $declarado = is_string($hostOrigen) ? strtolower($hostOrigen . ($puertoOrigen ? ':' . $puertoOrigen : '')) : '';
    if ($declarado === '' || $declarado !== $host) {
        insFallar(403, 'Origen no permitido.');
    }
}

/**
 * Llama a Formularios.Api. $ruta es relativa a api/insumos (ej. "salidas/5/anular"); $query ya codificada (RFC 3986).
 * Devuelve ['status' => int, 'tipo' => string, 'cuerpo' => string] o responde 502/503 si no hay comunicacion.
 */
function insLlamarApi(string $metodo, string $ruta, string $query, string $cuerpo, string $username, string $nivel): array
{
    $clave = defined('API_PREVENCION_SIGNING_KEY') ? API_PREVENCION_SIGNING_KEY : '';
    if ($clave === '') {
        insFallar(503, 'El servicio no está configurado.');
    }

    $base = preg_replace('#/api$#', '', rtrim(API_FORMULARIOS, '/'));
    $pathYQuery = '/api/insumos' . ($ruta === '' ? '' : '/' . $ruta) . ($query === '' ? '' : '?' . $query);

    $ts = (string) time();
    $userB64 = rtrim(strtr(base64_encode($username), '+/', '-_'), '=');
    $firma = rtrim(strtr(base64_encode(hash_hmac('sha256', $ts . "\n" . $metodo . "\n" . $pathYQuery . "\n" . $userB64 . "\n" . $nivel, $clave, true)), '+/', '-_'), '=');

    $cabeceras = ['X-WF-Ts: ' . $ts, 'X-WF-User: ' . $userB64, 'X-WF-Nivel: ' . $nivel, 'X-WF-Sig: ' . $firma, 'Expect:'];
    if ($cuerpo !== '') {
        $cabeceras[] = 'Content-Type: application/json';
    }

    $ch = curl_init($base . $pathYQuery);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $metodo,
        CURLOPT_HTTPHEADER => $cabeceras,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if (defined('CURLSSLOPT_NATIVE_CA')) {
        curl_setopt($ch, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
    }
    if (defined('API_PREVENCION_CAFILE') && API_PREVENCION_CAFILE !== '' && is_file(API_PREVENCION_CAFILE)) {
        curl_setopt($ch, CURLOPT_CAINFO, API_PREVENCION_CAFILE);
    }
    if ($cuerpo !== '') {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $cuerpo);
    }

    $respuesta = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $tipo = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    $errno = curl_errno($ch);
    curl_close($ch);

    if ($respuesta === false || $status === 0) {
        error_log('[insumos] sin comunicacion con Formularios.Api (curl ' . $errno . ').');
        insFallar(502, 'No se pudo comunicar con el servicio de insumos.');
    }
    if ($status === 401) {
        // Para el usuario no es un problema de sesion: es configuracion (clave o reloj) entre servidores.
        insFallar(502, 'El servicio de insumos rechazó la llamada (revisar configuración de la clave).');
    }

    return ['status' => $status, 'tipo' => $tipo, 'cuerpo' => (string) $respuesta];
}

/** Reenvia al navegador la respuesta de la API tal cual (estado, tipo y cuerpo). */
function insResponder(array $r): void
{
    http_response_code($r['status']);
    header('Content-Type: ' . ($r['tipo'] !== '' ? $r['tipo'] : 'application/json; charset=utf-8'));
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo $r['cuerpo'];
    exit;
}
