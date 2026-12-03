<?php
// Uso: php tests/aplicaciones_test.php  (solo CLI; no se publica)
// Comprueba que el registro de aplicaciones, el menu lateral y el catalogo de permisos no se desincronicen.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$raiz = dirname(__DIR__);
$apps = require $raiz . '/config/aplicaciones.php';
$modulos = require $raiz . '/config/modulos.php';
$sidebar = file_get_contents($raiz . '/includes/sidebar.php');
$fallas = [];
$ok = function (bool $cond, string $msg) use (&$fallas) { if (!$cond) { $fallas[] = $msg; } };

foreach ($apps as $id => $app) {
    foreach (['titulo', 'descripcion', 'icono', 'url', 'claves'] as $campo) {
        $ok(!empty($app[$campo]), "$id: falta $campo");
    }
    foreach ($app['claves'] as $clave) {
        $ok(isset($modulos[$clave]), "$id: la clave $clave no existe en config/modulos.php");
    }
    $ok(str_contains($sidebar, "appVisible('$id')"), "$id: sidebar.php no usa appVisible('$id')");
    $ok(str_contains($sidebar, 'href="' . $app['url'] . '"'), "$id: sidebar.php no enlaza {$app['url']}");
    foreach ($app['acciones'] ?? [] as $accion) {
        $ok(!empty($accion['titulo']) && !empty($accion['url']), "$id: accion incompleta");
        $ok(empty($accion['clave']) || in_array($accion['clave'], $app['claves'], true), "$id: accion con clave ajena");
        if (empty($accion['externo'])) {
            $ruta = $raiz . rtrim(parse_url($accion['url'], PHP_URL_PATH), '/') . '/index.php';
            $ok(is_file($ruta), "$id: la accion apunta a una pagina que no existe ({$accion['url']})");
        }
    }
    $ok(is_file($raiz . rtrim($app['url'], '/') . '/index.php'), "$id: la url no existe ({$app['url']})");
}
preg_match_all("/appVisible\('([a-z_]+)'\)/", $sidebar, $m);
foreach (array_unique($m[1]) as $id) { $ok(isset($apps[$id]), "sidebar.php usa una aplicacion no registrada: $id"); }
// Regla de seguridad: Guardias solo con RRHH.
$ok(!str_contains(file_get_contents($raiz . '/modules/operacion/index.php'), "hasModuleAccess('datos')"), 'Operacion vuelve a depender de la clave datos');
$ok(str_contains(file_get_contents($raiz . '/modules/datos/guardias/index.php'), "requireModuleAccess('rrhh')"), 'datos/guardias no exige rrhh');

echo $fallas ? "FALLAS:\n - " . implode("\n - ", $fallas) . "\n" : 'OK: ' . count($apps) . " aplicaciones sincronizadas con el menu\n";
exit($fallas ? 1 : 0);
