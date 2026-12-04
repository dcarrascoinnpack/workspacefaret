<?php
// Trazabilidad Central - llamadas firmadas a Formularios.Api (api/trazabilidad/ficha y /tablero), solo desde el servidor.
// Firma HMAC-SHA256 con clave PROPIA del modulo (API_TRAZABILIDAD_SIGNING_KEY en config/secrets.php) y un nonce de un
// solo uso: la API rechaza firmas vencidas o repetidas. La clave nunca llega al navegador.
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

require_once $_SERVER['DOCUMENT_ROOT'] . '/config/api.php';
$tcSecretos = $_SERVER['DOCUMENT_ROOT'] . '/config/secrets.php';
if (is_file($tcSecretos)) {
    require_once $tcSecretos;
}

/** @return array{ok: bool, datos: ?array, error: ?string} */
function tcFicha(string $tipo, ?string $empresa, int $numero, string $usuario): array
{
    $parametros = ['tipo' => $tipo] + ($empresa !== null ? ['empresa' => $empresa] : []) + ['numero' => (string) $numero];
    return tcLlamar('ficha', $parametros, $usuario);
}

/** Tablero (fase 2). $filtros ya validados por la pagina; los vacios no se envian. @return array{ok: bool, datos: ?array, error: ?string} */
function tcTablero(array $filtros, string $usuario): array
{
    return tcLlamar('tablero', array_filter($filtros, static fn($v) => $v !== null && $v !== ''), $usuario);
}

/** Panel de diferencias (fase 3). Mismo contrato que tcTablero. @return array{ok: bool, datos: ?array, error: ?string} */
function tcDiferencias(array $filtros, string $usuario): array
{
    return tcLlamar('diferencias', array_filter($filtros, static fn($v) => $v !== null && $v !== ''), $usuario);
}

/** @return array{ok: bool, datos: ?array, error: ?string} */
function tcLlamar(string $recurso, array $parametros, string $usuario): array
{
    $clave = defined('API_TRAZABILIDAD_SIGNING_KEY') ? API_TRAZABILIDAD_SIGNING_KEY : '';
    if ($clave === '') {
        return ['ok' => false, 'datos' => null, 'error' => 'Trazabilidad Central aún no está configurada en este servidor.'];
    }

    // API_FORMULARIOS termina en /api/; la ruta firmada es la que ve la API (sin el directorio virtual).
    $base = preg_replace('#/api/?$#', '', rtrim(defined('API_TRAZABILIDAD_URL') ? API_TRAZABILIDAD_URL : API_FORMULARIOS, '/'));
    $ruta = '/api/trazabilidad/' . $recurso . ($parametros ? '?' . http_build_query($parametros, '', '&', PHP_QUERY_RFC3986) : '');

    $ts = (string) time();
    $nonce = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    $usuarioB64 = rtrim(strtr(base64_encode($usuario), '+/', '-_'), '=');
    $firma = rtrim(strtr(base64_encode(hash_hmac('sha256', "$ts\n$nonce\nGET\n$ruta\n$usuarioB64", $clave, true)), '+/', '-_'), '=');

    $ch = curl_init($base . $ruta);
    curl_setopt_array($ch, [
        CURLOPT_HTTPHEADER => ['X-WF-Ts: ' . $ts, 'X-WF-Nonce: ' . $nonce, 'X-WF-User: ' . $usuarioB64, 'X-WF-Sig: ' . $firma, 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 50,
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
    $cuerpo = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $errno = curl_errno($ch);
    curl_close($ch);

    if ($cuerpo === false || $status === 0) {
        error_log('[trazabilidad] sin comunicacion con Formularios.Api (curl ' . $errno . ').');
        return ['ok' => false, 'datos' => null, 'error' => 'No se pudo comunicar con el servicio de trazabilidad. Intenta nuevamente.'];
    }
    if ($status === 200) {
        $datos = json_decode((string) $cuerpo, true);
        return is_array($datos)
            ? ['ok' => true, 'datos' => $datos, 'error' => null]
            : ['ok' => false, 'datos' => null, 'error' => 'El servicio de trazabilidad respondió en un formato inesperado.'];
    }
    if ($status === 400 || $status === 429 || ($status === 503 && $recurso !== 'ficha')) {
        // Mensajes de validacion propios de la API (cortos; llegan como cadena JSON por el Accept). Se escapan al mostrarlos.
        $mensaje = json_decode((string) $cuerpo);
        return ['ok' => false, 'datos' => null, 'error' => mb_substr(trim(is_string($mensaje) ? $mensaje : (string) $cuerpo), 0, 200)];
    }
    error_log('[trazabilidad] Formularios.Api respondio ' . $status . '.');
    return ['ok' => false, 'datos' => null, 'error' => $status === 401
        ? 'El servicio de trazabilidad rechazó la llamada (revisar la configuración de la clave entre servidores).'
        : 'El servicio de trazabilidad no está disponible en este momento.'];
}
