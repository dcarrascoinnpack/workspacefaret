<?php
// Trazabilidad Central: categorias y helpers de presentacion compartidos por la ficha (index.php), el tablero (tablero/) y el
// panel de diferencias (diferencias/).
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

const TC_CATEGORIAS = [
    'CUADRA' => 'Cuadra', 'STOCK_PROBABLE' => 'Stock probable en planta', 'SIN_DESPACHO' => 'Sin despachos aún',
    'DIF_MENOR' => 'Diferencia menor', 'FACTOR_PENDIENTE' => 'Conversión por confirmar',
    'SALDO_MAYOR_QUE_PENDIENTE' => 'Saldo mayor que lo pendiente', 'CERRADA_CON_SALDO' => 'NV cerrada con saldo',
    'SOBRE_DESPACHO' => 'Despacho mayor que lo paletizado', 'SIN_PALLETS' => 'Sin pallets registrados', 'SIN_DATOS_SAP' => 'Sin datos de SAP',
    'SIN_DATOS_PALETIZADO' => 'Paletizado no disponible', 'PALLETS_SIN_CANTIDAD' => 'Pallets sin cantidad', 'FUERA_DE_ALCANCE' => 'Venta dentro del grupo',
    'NV_AMBIGUA' => 'Número de NV repetido en SAP', 'INTERCOMPANIA' => 'Venta intercompañía', 'SIN_PRODUCIDO' => 'Producido no disponible',
    'ANTERIOR_AL_CORTE' => 'NV anterior al registro de pallets',
];

function tcE($v): string { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }
function tcN($v): string { return $v === null ? '—' : number_format((float) $v, 0, ',', '.'); }
function tcTag(string $tipo, string $texto = ''): string
{
    $clases = ['real' => 'Real', 'doc' => 'Documental', 'est' => 'Estimado', 'nd' => 'No disponible'];
    return '<span class="tc-tag tc-' . $tipo . '">' . tcE($texto !== '' ? $texto : $clases[$tipo]) . '</span>';
}
function tcConfianza(string $c): string
{
    $clase = ['Alta' => 'badge-success', 'Media' => 'badge-warning', 'Baja' => 'badge-danger'][$c] ?? null;
    return $clase ? '<span class="badge ' . $clase . '">Confianza ' . tcE(mb_strtolower($c)) . '</span>' : tcTag('nd');
}
function tcPaso(string $titulo, ?string $valor, string $tag, string $nota = ''): string
{
    return '<div class="tc-paso"><span class="tc-paso-titulo">' . tcE($titulo) . '</span><strong>' . ($valor === null ? '—' : tcE($valor)) . '</strong>'
        . $tag . ($nota !== '' ? '<small>' . tcE($nota) . '</small>' : '') . '</div>';
}

// Fase 3: clases de diferencia (la API las define; aqui solo el texto para mostrar).
const TC_CLASES = [
    'DIFERENCIA' => 'Diferencia entre fuentes', 'REGLA' => 'Regla por confirmar', 'FUENTE' => 'Falta un dato',
];

function tcGravedad(string $g): string
{
    $clase = ['Alta' => 'badge-danger', 'Media' => 'badge-warning', 'Baja' => 'badge-success'][$g] ?? null;
    return $clase ? '<span class="badge ' . $clase . '">Gravedad ' . tcE(mb_strtolower($g)) . '</span>' : '';
}

/** Navegacion entre las vistas del modulo. $actual: '', 'tablero' o 'diferencias'. */
function tcVistas(string $actual): string
{
    $html = '<nav class="tc-vistas" aria-label="Vistas de Trazabilidad Central">';
    foreach (['' => ['bi-search', 'Buscar NP / NV'], 'tablero' => ['bi-speedometer2', 'Tablero'], 'diferencias' => ['bi-exclamation-diamond', 'Diferencias']] as $ruta => [$icono, $texto]) {
        $html .= '<a href="/modules/trazabilidad/' . ($ruta === '' ? '' : $ruta . '/') . '"' . ($ruta === $actual ? ' aria-current="page"' : '')
            . '><i class="bi ' . $icono . '" aria-hidden="true"></i> ' . tcE($texto) . '</a>';
    }
    return $html . '</nav>';
}

/** Numero de NV con enlace a su ficha 360 (sin enlace si la NV no se puede abrir: sin leer o repetida en SAP). */
function tcEnlaceNv(string $empresa, int $docNum, bool $enlace = true): string
{
    if (!$enlace) {
        return tcE($docNum);
    }
    $tipo = $empresa === 'FARET' ? 'nv-faret' : 'nv-innpack';
    return '<a href="/modules/trazabilidad/?' . tcE(http_build_query(['tipo' => $tipo, 'numero' => $docNum])) . '" title="Abrir la ficha 360">' . tcE($docNum) . '</a>';
}
