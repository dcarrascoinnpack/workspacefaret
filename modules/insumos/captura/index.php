<?php
// Control de Insumos - formulario PUBLICO de captura (QR en planta). Sin login.
// Pagina aislada a proposito: sin sidebar, topbar ni enlaces al resto del portal. No inicia sesion PHP ni lee datos del
// portal. El navegador solo llama a catalogo.php (busqueda SAP sin stock ni costos, y referencia del articulo elegido)
// y al endpoint publico de Formularios.Api que crea la captura.
// Toda captura queda PENDIENTE hasta que un administrador la apruebe: no descuenta stock por si sola.
require_once $_SERVER['DOCUMENT_ROOT'] . '/config/api.php';

$apiOrigen = parse_url(API_FORMULARIOS, PHP_URL_SCHEME) . '://' . parse_url(API_FORMULARIOS, PHP_URL_HOST)
    . (parse_url(API_FORMULARIOS, PHP_URL_PORT) ? ':' . parse_url(API_FORMULARIOS, PHP_URL_PORT) : '');

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net; img-src 'self' data:; connect-src 'self' " . $apiOrigen . "; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>Registro de consumo de insumos</title>
<link rel="icon" type="image/png" href="/assets/img/welcome/logo-workspace-faret.png">
<link rel="stylesheet" href="/assets/css/main.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
<link rel="stylesheet" href="/assets/css/formularios/formularios.css?v=20261203">
</head>
<body class="ins-publico">

<main class="form-mobile-shell" style="margin:0 auto;">

    <div class="form-hero-mobile">
        <div class="form-hero-icon"><i class="bi bi-box-seam"></i></div>
        <div>
            <span class="form-eyebrow">Control de Insumos</span>
            <h1>Registrar consumo</h1>
            <p>Informa el insumo que retiraste. Fecha y hora se registran solas; el consumo queda pendiente de revisión.</p>
        </div>
    </div>

    <div id="formAlert" class="form-alert" style="display:none;" role="alert"></div>

    <form id="capturaForm" class="form-card-mobile" autocomplete="off" novalidate
          data-api="<?= htmlspecialchars(API_FORMULARIOS) ?>">

        <div class="form-grid-mobile">
            <!-- Empresa y operador recordados en este telefono: se muestran en una linea (con "Cambiar"). -->
            <div class="ins-recordado" id="recordado" style="display:none;">
                <div>
                    <small>Registras como</small>
                    <strong id="recordadoTexto"></strong>
                </div>
                <button type="button" class="ins-link" id="btnCambiar">Cambiar</button>
            </div>

            <div class="field" id="campoEmpresa">
                <label for="empresa">Empresa *</label>
                <select id="empresa" required>
                    <option value="">Selecciona…</option>
                    <option value="FARET">Faret</option>
                    <option value="INNPACK">Innpack</option>
                </select>
            </div>

            <div class="field">
                <label for="np">NP</label>
                <input type="text" id="np" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="off" enterkeyhint="next" placeholder="Ej.: 23067">
            </div>

            <div class="field">
                <label for="buscarInsumo">Insumo *</label>
                <div class="ins-recientes" id="recientes" style="display:none;" aria-label="Insumos usados recientemente"></div>
                <input type="search" id="buscarInsumo" placeholder="Elige primero la empresa" disabled maxlength="40" enterkeyhint="search" autocomplete="off">
                <select id="insumo" required disabled size="1" style="margin-top:8px;">
                    <option value="">—</option>
                </select>
            </div>

            <div class="field">
                <label for="cantidad">Cantidad * <span id="unidad" class="ins-unidad"></span></label>
                <input type="text" id="cantidad" inputmode="decimal" required maxlength="16" placeholder="Ej.: 12,5">
            </div>

            <div class="field" id="campoOperador">
                <label for="operador">Operador *</label>
                <input type="text" id="operador" required maxlength="100" autocomplete="name" placeholder="Tu nombre">
            </div>

            <button type="button" class="ins-link" id="btnObservacion"><i class="bi bi-plus-lg"></i> Agregar observación</button>
            <div class="field" id="campoObservacion" style="display:none;">
                <label for="observacion">Observación</label>
                <textarea id="observacion" rows="3" maxlength="300"></textarea>
            </div>

            <!-- Campo trampa para robots: oculto a personas y lectores de pantalla. -->
            <div aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;">
                <label for="web">No completar</label>
                <input type="text" id="web" tabindex="-1" autocomplete="off">
            </div>
        </div>

        <button type="submit" class="form-submit-btn" id="btnEnviar">
            <i class="bi bi-send"></i> Enviar consumo
        </button>
    </form>

    <div id="exito" class="form-card-mobile" style="display:none;text-align:center;">
        <i class="bi bi-check-circle" style="font-size:48px;color:#16a34a;"></i>
        <h2 style="margin:12px 0 4px;">Consumo enviado</h2>
        <p id="exitoDetalle"></p>
        <button type="button" class="form-submit-btn" id="btnOtro"><i class="bi bi-plus-lg"></i> Registrar otro</button>
    </div>
</main>

<script src="/assets/js/insumos/insumos-captura.js?v=20261203"></script>
</body>
</html>
