<?php
// Control de Insumos - validacion de sesion para los paneles (api.php y sap.php). Las llamadas firmadas a
// Formularios.Api estan en _firma.php (compartido con el formulario publico, que no abre sesion).
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/_firma.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';

const INS_MODULO = 'insumos';
const INS_MAX_CUERPO = 262144;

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
