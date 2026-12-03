<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';

function siguienteUrlSegura(?string $next): string
{
    if (!$next || $next[0] !== '/' || str_starts_with($next, '//') || str_contains($next, '://')) {
        return '/modules/operacion/';
    }

    return $next;
}

$siguiente = siguienteUrlSegura($_GET['next'] ?? null);

if (currentUser() !== null) {
    header('Location: ' . $siguiente);
    exit;
}

$error = null;
$username = '';
$aviso = null;

if ($_SERVER['REQUEST_METHOD'] !== 'POST' && ($_GET['motivo'] ?? '') === 'expirada') {
    $aviso = 'Tu sesión expiró por inactividad. Ingresa nuevamente.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username'] ?? '');
    $password = (string) ($_POST['password'] ?? '');

    if ($username === '' || $password === '') {
        $error = 'Ingresa usuario y contraseña.';
    } else {
        $resultado = intentarLogin($username, $password);

        if ($resultado['ok']) {
    session_regenerate_id(true);
    $usuario = currentUser();

    if (!empty($usuario['debe_cambiar_password'])) {
        header('Location: /auth/cambiar-password.php');
        exit;
    }

    header('Location: ' . $siguiente);
    exit;
}

        $error = $resultado['error'];
    }
}
?>
<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Iniciar sesión — Workspace Faret</title>
    <link rel="icon" type="image/png" href="/assets/img/welcome/logo-workspace-faret.png">
    <script>try { var t = localStorage.getItem('workspace-theme'); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); } catch (e) {}</script>
    <link rel="stylesheet" href="/assets/css/auth/auth.css?v=20261210">
</head>

<body class="auth-split">

    <aside class="auth-lado">
        <div class="auth-lado-marca">Workspace<small>FARET · INNPACK</small></div>
        <div>
            <h2>Un solo lugar para operar.</h2>
            <p>Logística, calidad, planificación, SAP y formularios corporativos, con acceso según tu rol.</p>
        </div>
        <small>Uso interno de FARET e INNPACK.</small>
    </aside>

    <main class="auth-form-lado">
    <div class="auth-card">

        <div class="auth-logos">
            <img src="/assets/img/logo-faret.png" alt="Faret">
            <img src="/assets/img/logo-innpack.png" alt="Innpack">
        </div>

        <h1>Iniciar sesión</h1>

        <?php if ($aviso && !$error): ?>
            <p class="auth-instructions"><?= htmlspecialchars($aviso) ?></p>
        <?php endif; ?>

        <?php if ($error): ?>
            <div class="auth-error"><?= htmlspecialchars($error) ?></div>
        <?php endif; ?>

        <form method="post" action="/auth/login.php?next=<?= urlencode($siguiente) ?>">

            <div class="auth-field">
                <label for="username">Usuario</label>
                <input type="text" id="username" name="username" autocomplete="username" required autofocus value="<?= htmlspecialchars($username) ?>">
            </div>

            <div class="auth-field">
                <label for="password">Contraseña</label>
                <div class="auth-password-wrap">
                    <input type="password" id="password" name="password" autocomplete="current-password" required>
                    <button type="button" class="auth-password-toggle" data-target="password"></button>
                </div>
            </div>

            <button type="submit" class="btn-auth">Ingresar</button>

        </form>

        <a href="/modules/welcome/" class="auth-link">Volver al inicio</a>

    </div>
    </main>

    <script src="/assets/js/auth/password-toggle.js"></script>

</body>

</html>
