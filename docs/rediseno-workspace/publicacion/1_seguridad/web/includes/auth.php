<?php

date_default_timezone_set('America/Santiago');

const MAX_INTENTOS_FALLIDOS = 5;
const BLOQUEO_MINUTOS = 15;
const SESSION_INACTIVIDAD_MINUTOS = 120;

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    session_start();
}

function getAuthPdo(): PDO
{
    static $pdo = null;

    if ($pdo !== null) {
        return $pdo;
    }

    $dataDir = $_SERVER['DOCUMENT_ROOT'] . '/data';

    if (!is_dir($dataDir)) {
        mkdir($dataDir, 0770, true);
    }

    $pdo = new PDO('sqlite:' . $dataDir . '/auth.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            rol TEXT NOT NULL,
            activo INTEGER NOT NULL DEFAULT 1,
            debe_cambiar_password INTEGER NOT NULL DEFAULT 1,
            intentos_fallidos INTEGER NOT NULL DEFAULT 0,
            bloqueado_hasta TEXT NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime(\'now\'))
        )
    ');

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS usuario_modulos (
            usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
            modulo_clave TEXT NOT NULL,
            nivel TEXT NOT NULL DEFAULT \'gestionar\',
            PRIMARY KEY (usuario_id, modulo_clave)
        )
    ');

    $columnasUsuarioModulos = $pdo->query('PRAGMA table_info(usuario_modulos)')->fetchAll(PDO::FETCH_COLUMN, 1);

    if (!in_array('nivel', $columnasUsuarioModulos, true)) {
        $pdo->exec("ALTER TABLE usuario_modulos ADD COLUMN nivel TEXT NOT NULL DEFAULT 'gestionar'");
    }

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS usuario_perfil (
            usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id),
            email TEXT,
            telefono TEXT,
            cargo TEXT,
            area TEXT,
            actualizado_en TEXT
        )
    ');

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS novedades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titulo TEXT NOT NULL,
            cuerpo TEXT NOT NULL,
            creado_por INTEGER REFERENCES usuarios(id),
            creado_en TEXT NOT NULL DEFAULT (datetime(\'now\')),
            activo INTEGER NOT NULL DEFAULT 1
        )
    ');

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS documentos_tecnicos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sistema TEXT NOT NULL,
            titulo TEXT NOT NULL,
            contenido TEXT NOT NULL,
            creado_por INTEGER REFERENCES usuarios(id),
            creado_en TEXT NOT NULL DEFAULT (datetime(\'now\')),
            actualizado_en TEXT NULL,
            activo INTEGER NOT NULL DEFAULT 1
        )
    ');

    // Segmentación de audiencia de novedades (added 2026-09-22). Una novedad sin filas en
    // ninguna de las dos tablas es visible para todos (comportamiento original, compatible con
    // las novedades ya publicadas antes de esta fecha). Con filas, es visible si el rol del
    // usuario o alguno de sus módulos coincide (ver obtenerNovedadesActivas()).
    $pdo->exec('
        CREATE TABLE IF NOT EXISTS novedad_roles (
            novedad_id INTEGER NOT NULL REFERENCES novedades(id),
            rol TEXT NOT NULL,
            PRIMARY KEY (novedad_id, rol)
        )
    ');

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS novedad_modulos (
            novedad_id INTEGER NOT NULL REFERENCES novedades(id),
            modulo_clave TEXT NOT NULL,
            PRIMARY KEY (novedad_id, modulo_clave)
        )
    ');

    return $pdo;
}

// $usuario: currentUser() del que consulta. admin_ti siempre ve todo (mismo criterio que
// hasModuleAccess()); para el resto, una novedad sin audiencia asignada es visible para todos
// (compatible con las novedades publicadas antes de la segmentación) y una novedad con audiencia
// es visible si el rol del usuario o alguno de sus módulos coincide.
function obtenerNovedadesActivas(int $limite, array $usuario): array
{
    $pdo = getAuthPdo();

    $todas = $pdo->query('
        SELECT n.id, n.titulo, n.cuerpo, n.creado_en, u.nombre AS autor
        FROM novedades n
        LEFT JOIN usuarios u ON u.id = n.creado_por
        WHERE n.activo = 1
        ORDER BY n.creado_en DESC
    ')->fetchAll(PDO::FETCH_ASSOC);

    if (count($todas) === 0 || $usuario['rol'] === 'admin_ti') {
        return array_slice($todas, 0, $limite);
    }

    $rolesPorNovedad = [];
    foreach ($pdo->query('SELECT novedad_id, rol FROM novedad_roles') as $fila) {
        $rolesPorNovedad[$fila['novedad_id']][] = $fila['rol'];
    }

    $modulosPorNovedad = [];
    foreach ($pdo->query('SELECT novedad_id, modulo_clave FROM novedad_modulos') as $fila) {
        $modulosPorNovedad[$fila['novedad_id']][] = $fila['modulo_clave'];
    }

    $modulosUsuario = currentUserModules();
    $visibles = [];

    foreach ($todas as $n) {
        $roles = $rolesPorNovedad[$n['id']] ?? [];
        $modulos = $modulosPorNovedad[$n['id']] ?? [];
        $segmentada = count($roles) > 0 || count($modulos) > 0;

        $coincide = !$segmentada
            || in_array($usuario['rol'], $roles, true)
            || count(array_intersect($modulos, $modulosUsuario)) > 0;

        if ($coincide) {
            $visibles[] = $n;

            if (count($visibles) >= $limite) {
                break;
            }
        }
    }

    return $visibles;
}

function obtenerPerfilUsuario(int $usuarioId): array
{
    $stmt = getAuthPdo()->prepare('SELECT email, telefono, cargo, area FROM usuario_perfil WHERE usuario_id = ?');
    $stmt->execute([$usuarioId]);

    return $stmt->fetch(PDO::FETCH_ASSOC) ?: ['email' => '', 'telefono' => '', 'cargo' => '', 'area' => ''];
}

function nowLocal(): string
{
    return date('Y-m-d H:i:s');
}

function obtenerSistemasDocumentacion(): array
{
    return getAuthPdo()
        ->query('SELECT DISTINCT sistema FROM documentos_tecnicos WHERE activo = 1 ORDER BY sistema')
        ->fetchAll(PDO::FETCH_COLUMN);
}

function sanitizarHtmlDocumentacion(string $html): string
{
    $tagsPermitidas = [
        'section', 'h2', 'h3', 'h4', 'p', 'strong', 'em', 'b', 'i',
        'ul', 'ol', 'li', 'br', 'hr', 'code', 'pre', 'div', 'span',
        'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a',
    ];

    $clasesPermitidas = [
        'callout', 'warn', 'callout-label',
        'table-wrap',
        'pill', 'status-pill', 'pill-ok', 'pill-warn', 'pill-info', 'status-ok', 'status-warn', 'status-info',
        'grid-2', 'card',
        'kpi-row', 'kpi', 'k', 'v',
        'stack-list', 'stack-item',
        'flow', 'node', 'arrow',
        'example-preview', 'example-label',
        'lead', 'muted', 'plain',
    ];

    $dom = new DOMDocument();
    libxml_use_internal_errors(true);
    $dom->loadHTML(
        '<?xml encoding="utf-8"?><div id="__root_sanitizar__">' . $html . '</div>',
        LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD
    );
    libxml_clear_errors();

    $root = $dom->getElementById('__root_sanitizar__');

    if ($root === null) {
        return '';
    }

    limpiarNodoDocumentacion($root, $tagsPermitidas, $clasesPermitidas);

    $resultado = '';
    foreach (iterator_to_array($root->childNodes) as $hijo) {
        $resultado .= $dom->saveHTML($hijo);
    }

    return $resultado;
}

function limpiarNodoDocumentacion(DOMNode $nodo, array $tagsPermitidas, array $clasesPermitidas): void
{
    foreach (iterator_to_array($nodo->childNodes) as $hijo) {
        if ($hijo->nodeType === XML_TEXT_NODE) {
            continue;
        }

        if ($hijo->nodeType !== XML_ELEMENT_NODE) {
            $nodo->removeChild($hijo);
            continue;
        }

        $tag = strtolower($hijo->nodeName);

        if (!in_array($tag, $tagsPermitidas, true)) {
            $nodo->removeChild($hijo);
            continue;
        }

        if ($hijo->hasAttributes()) {
            foreach (iterator_to_array($hijo->attributes) as $attr) {
                $nombreAttr = strtolower($attr->name);

                if ($nombreAttr === 'class') {
                    $clasesLimpias = array_values(array_intersect(
                        preg_split('/\s+/', trim($attr->value)),
                        $clasesPermitidas
                    ));

                    if ($clasesLimpias) {
                        $hijo->setAttribute('class', implode(' ', $clasesLimpias));
                    } else {
                        $hijo->removeAttribute('class');
                    }

                    continue;
                }

                if ($tag === 'a' && $nombreAttr === 'href' && preg_match('/^(https?:|mailto:)/i', trim($attr->value))) {
                    continue;
                }

                if ($tag === 'a' && $nombreAttr === 'target' && $attr->value === '_blank') {
                    continue;
                }

                if (in_array($nombreAttr, ['colspan', 'rowspan'], true) && in_array($tag, ['td', 'th'], true)) {
                    continue;
                }

                $hijo->removeAttribute($attr->name);
            }

            if ($tag === 'a' && $hijo->getAttribute('target') === '_blank') {
                $hijo->setAttribute('rel', 'noopener noreferrer');
            }
        }

        limpiarNodoDocumentacion($hijo, $tagsPermitidas, $clasesPermitidas);
    }
}

function obtenerModulosCatalogo(): array
{
    return require $_SERVER['DOCUMENT_ROOT'] . '/config/modulos.php';
}

// Registro unico de aplicaciones (config/aplicaciones.php): fuente comun del menu lateral y del inicio.
function obtenerAplicacionesCatalogo(): array
{
    static $catalogo = null;

    if ($catalogo === null) {
        $catalogo = require $_SERVER['DOCUMENT_ROOT'] . '/config/aplicaciones.php';
    }

    return $catalogo;
}

// true si el usuario tiene alguna de las claves de la aplicacion. Misma regla para el menu y para el inicio.
function appVisible(string $id): bool
{
    foreach (obtenerAplicacionesCatalogo()[$id]['claves'] ?? [] as $clave) {
        if (hasModuleAccess($clave)) {
            return true;
        }
    }

    return false;
}

// Aplicaciones que el usuario actual puede abrir, con sus acciones ya filtradas por clave.
function aplicacionesVisibles(): array
{
    $visibles = [];

    foreach (obtenerAplicacionesCatalogo() as $id => $app) {
        if (!appVisible($id)) {
            continue;
        }

        $app['acciones'] = array_values(array_filter(
            $app['acciones'] ?? [],
            fn($accion) => empty($accion['clave']) || hasModuleAccess($accion['clave'])
        ));
        $visibles[$id] = $app;
    }

    return $visibles;
}

function obtenerRolesCatalogo(): array
{
    return [
        'admin_ti' => 'Admin TI',
        'rrhh' => 'RRHH',
        'diseno' => 'Diseño',
        'planificacion' => 'Planificación',
        'logistica' => 'Logística',
        'calidad' => 'Calidad',
        'administrativo' => 'Administrativo',
    ];
}

function currentUser(): ?array
{
    return $_SESSION['usuario'] ?? null;
}

function requireLogin(): void
{
    $usuario = currentUser();

    if ($usuario === null) {
        $next = urlencode($_SERVER['REQUEST_URI'] ?? '/');
        header('Location: /auth/login.php?next=' . $next);
        exit;
    }

    if (isset($_SESSION['ultimo_acceso']) && (time() - $_SESSION['ultimo_acceso']) > SESSION_INACTIVIDAD_MINUTOS * 60) {
        $next = urlencode($_SERVER['REQUEST_URI'] ?? '/');
        cerrarSesionUsuario();
        header('Location: /auth/login.php?motivo=expirada&next=' . $next);
        exit;
    }

    $_SESSION['ultimo_acceso'] = time();

    $rutaActual = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);

    if (
        !empty($usuario['debe_cambiar_password'])
        && $rutaActual !== '/auth/cambiar-password.php'
        && $rutaActual !== '/auth/logout.php'
    ) {
        header('Location: /auth/cambiar-password.php');
        exit;
    }
}

function currentUserModules(): array
{
    $usuario = currentUser();

    if ($usuario === null) {
        return [];
    }

    $stmt = getAuthPdo()->prepare('SELECT modulo_clave FROM usuario_modulos WHERE usuario_id = ?');
    $stmt->execute([$usuario['id']]);

    return $stmt->fetchAll(PDO::FETCH_COLUMN);
}

function hasModuleAccess(string $clave): bool
{
    $usuario = currentUser();

    if ($usuario === null) {
        return false;
    }

    if ($usuario['rol'] === 'admin_ti') {
        return true;
    }

    return in_array($clave, currentUserModules(), true);
}

function moduleAccessLevel(string $clave): ?string
{
    $usuario = currentUser();

    if ($usuario === null) {
        return null;
    }

    if ($usuario['rol'] === 'admin_ti') {
        return 'gestionar';
    }

    $stmt = getAuthPdo()->prepare('SELECT nivel FROM usuario_modulos WHERE usuario_id = ? AND modulo_clave = ?');
    $stmt->execute([$usuario['id'], $clave]);
    $nivel = $stmt->fetchColumn();

    return $nivel !== false ? $nivel : null;
}

function mostrarAccesoDenegado(string $mensaje): void
{
    http_response_code(403);
    echo '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">'
        . '<title>Acceso no autorizado</title>'
        . '<link rel="icon" type="image/png" href="/assets/img/welcome/logo-workspace-faret.png">'
        . '<link rel="stylesheet" href="/assets/css/auth/auth.css"></head><body>'
        . '<div class="auth-card"><h1>Acceso no autorizado</h1>'
        . '<div class="auth-error">' . htmlspecialchars($mensaje) . '</div>'
        . '<a href="/modules/operacion/" class="auth-link">Volver al inicio</a></div></body></html>';
    exit;
}

function requireModuleAccess(string $clave): void
{
    requireLogin();

    if (!hasModuleAccess($clave)) {
        mostrarAccesoDenegado('Tu usuario no tiene acceso a este módulo. Solicita el permiso al administrador TI.');
    }
}

function requireAdminTi(): void
{
    requireLogin();

    if (currentUser()['rol'] !== 'admin_ti') {
        mostrarAccesoDenegado('Esta sección es exclusiva del administrador TI.');
    }
}

function generarPasswordTemporal(int $longitud = 10): string
{
    $alfabeto = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    $password = '';

    for ($i = 0; $i < $longitud; $i++) {
        $password .= $alfabeto[random_int(0, strlen($alfabeto) - 1)];
    }

    return $password;
}

function intentarLogin(string $username, string $password): array
{
    $pdo = getAuthPdo();

    $stmt = $pdo->prepare('SELECT * FROM usuarios WHERE username = ?');
    $stmt->execute([$username]);
    $usuario = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$usuario) {
        return ['ok' => false, 'error' => 'Usuario o contraseña incorrectos.'];
    }

    if ((int) $usuario['activo'] === 0) {
        return ['ok' => false, 'error' => 'Este usuario está deshabilitado.'];
    }

    if (!empty($usuario['bloqueado_hasta']) && $usuario['bloqueado_hasta'] > gmdate('Y-m-d H:i:s')) {
        return ['ok' => false, 'error' => 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta nuevamente en unos minutos.'];
    }

    if (!password_verify($password, $usuario['password_hash'])) {
        $intentos = (int) $usuario['intentos_fallidos'] + 1;
        $bloqueadoHasta = null;

        if ($intentos >= MAX_INTENTOS_FALLIDOS) {
            $bloqueadoHasta = gmdate('Y-m-d H:i:s', time() + BLOQUEO_MINUTOS * 60);
            $intentos = 0;
        }

        $update = $pdo->prepare('UPDATE usuarios SET intentos_fallidos = ?, bloqueado_hasta = ? WHERE id = ?');
        $update->execute([$intentos, $bloqueadoHasta, $usuario['id']]);

        return ['ok' => false, 'error' => 'Usuario o contraseña incorrectos.'];
    }

    $reset = $pdo->prepare('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?');
    $reset->execute([$usuario['id']]);

    $_SESSION['usuario'] = [
        'id' => (int) $usuario['id'],
        'nombre' => $usuario['nombre'],
        'username' => $usuario['username'],
        'rol' => $usuario['rol'],
        'debe_cambiar_password' => (bool) $usuario['debe_cambiar_password'],
    ];
    $_SESSION['ultimo_acceso'] = time();

    return ['ok' => true];
}

function cerrarSesionUsuario(): void
{
    $_SESSION = [];
    session_destroy();
}
