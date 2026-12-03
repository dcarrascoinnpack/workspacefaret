<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/includes/auth.php';
requireModuleAccess('datos');

ob_start();
?>

<div class="hero">
    <h1>Reportes</h1>
    <p>Consulta histórica y búsqueda de registros.</p>
</div>

<div class="cards">

    <?php if (hasModuleAccess('rrhh')): // Guardias: solo con RRHH ?>
    <a class="card" href="../guardias/">
        <div class="card-icon">
            <i class="bi bi-shield-check"></i>
        </div>

        <h2>Reporte Guardias</h2>

        <p>
            Revisión de recorridos, puntos de control y registros operacionales.
        </p>
    </a>
    <?php endif; ?>

</div>

<?php
$contenido = ob_get_clean();
include $_SERVER['DOCUMENT_ROOT'] . '/layouts/app.php';
