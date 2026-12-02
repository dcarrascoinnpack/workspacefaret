<?php
// Control de Insumos - cliente server-side hacia Formularios.Api (api/insumos/*). Solo se incluye desde api.php y sap.php.
// Firma cada llamada (HMAC) con la clave compartida Workspace <-> API (la misma de Extintores, config/secrets.php).
// La clave nunca llega al navegador; la API vuelve a verificar firma, ruta y nivel.
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/config/api.php';

$insSecretsPath = $_SERVER['DOCUMENT_ROOT'] . '/config/secrets.php';
if (file_exists($insSecretsPath)) {
    require_once $insSecretsPath;
}

const INS_MODULO = 'insumos';
const INS_MAX_CUERPO = 262144;

function insFallar(int $status, string $mensaje): void
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo $mensaje;
    exit;
}

/**
 * Valida sesion activa, permiso al modulo y (si se pide) nivel gestionar. Devuelve [usuario, nivel].
 * Responde 401/403 en texto plano (nunca redirige: lo llaman fetch()).
 */
function insExigirSesion(bool $requiereGestionar): array
{
    $usuario = currentUser();
    if ($usuario === null) {
        insFallar(401, 'Tu sesión expiró. Vuelve a iniciar sesión.');
    }
    if (isset($_SESSION['ultimo_acceso']) && (time() - $_SESSION['ultimo_acceso']) > SESSION_INACTIVIDAD_MINUTOS * 60) {
        insFallar(401, 'Tu sesión expiró por inactividad. Vuelve a iniciar sesión.');
    }

    $st = getAuthPdo()->prepare('SELECT activo, debe_cambiar_password FROM usuarios WHERE id = ?');
    $st->execute([(int) $usuario['id']]);
    $fila = $st->fetch(PDO::FETCH_ASSOC);
    if (!$fila || (int) $fila['activo'] !== 1 || (int) $fila['debe_cambiar_password'] === 1) {
        insFallar(401, 'Tu sesión ya no es válida.');
    }

    $nivel = moduleAccessLevel(INS_MODULO);
    if ($nivel === null || ($requiereGestionar && $nivel !== 'gestionar')) {
        insFallar(403, 'No tienes permiso para esta operación.');
    }

    $_SESSION['ultimo_acceso'] = time();
    session_write_close();   // no bloquear llamadas paralelas de la misma sesion

    return [$usuario, $nivel === 'gestionar' ? 'gestionar' : 'ver'];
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
        error_log('[insumos/_api.php] sin comunicacion con Formularios.Api (curl ' . $errno . ').');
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
