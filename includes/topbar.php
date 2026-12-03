<?php
$usuarioActual = currentUser();
$topbarIniciales = '';
$topbarRol = '';
if ($usuarioActual) {
    $partes = preg_split('/\s+/', trim($usuarioActual['nombre']));
    $topbarIniciales = mb_strtoupper(mb_substr($partes[0] ?? '', 0, 1) . mb_substr($partes[1] ?? '', 0, 1));
    $topbarRol = obtenerRolesCatalogo()[$usuarioActual['rol']] ?? '';
}
?>

<div class="topbar">

    <div class="topbar-left">
        <?php if ($usuarioActual): ?>
            <button type="button" id="sidebarToggle" class="theme-toggle sidebar-toggle" title="Mostrar u ocultar menú" aria-label="Mostrar u ocultar menú">
                <i class="bi bi-list"></i>
            </button>
        <?php endif; ?>
        <span class="topbar-marca">Workspace<small>FARET · INNPACK</small></span>
    </div>

    <div class="topbar-actions">
        <button type="button" id="themeToggle" class="theme-toggle" title="Cambiar entre tema claro y oscuro" aria-label="Cambiar tema" data-recorrido="tema">
            <i class="bi bi-moon-stars-fill"></i>
        </button>

        <?php if ($usuarioActual): ?>
            <a href="/modules/operacion/?novedades=1" class="theme-toggle" title="Novedades y recorrido guiado" aria-label="Novedades y recorrido guiado">
                <i class="bi bi-stars"></i>
            </a>
            <a href="/modules/perfil/" class="topbar-usuario" title="Mi perfil">
                <span class="topbar-avatar"><?= htmlspecialchars($topbarIniciales) ?></span>
                <span><?= htmlspecialchars($usuarioActual['nombre']) ?><small><?= htmlspecialchars($topbarRol) ?></small></span>
            </a>
            <a href="/auth/logout.php" class="btn-secondary topbar-salir" title="Cerrar sesión">
                <i class="bi bi-box-arrow-right"></i>
                <span>Salir</span>
            </a>
        <?php else: ?>
            <a href="/auth/login.php" class="btn-secondary">
                <i class="bi bi-box-arrow-in-right"></i>
                Iniciar sesión
            </a>
        <?php endif; ?>
    </div>

</div>
