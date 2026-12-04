<?php

// Registro unico de las aplicaciones del portal: lo usan el menu lateral (includes/sidebar.php) y el inicio
// (modules/operacion/). Una aplicacion se muestra si el usuario tiene ALGUNA de sus claves (config/modulos.php).
// 'acciones' = accesos directos reales del inicio; 'clave' limita una accion a una clave concreta.
// Al agregar un modulo: sumarlo aqui y poner su bloque en sidebar.php con appVisible('<id>').

return [
    'portal_sap' => [
        'titulo' => 'Portal SAP', 'descripcion' => 'Inventario, ventas, compras y logística de SAP, solo lectura.',
        'icono' => 'bi-diagram-2', 'url' => '/modules/sap/',
        'claves' => ['portal_sap', 'portal_sap_ventas', 'portal_sap_compras', 'portal_sap_logistica', 'portal_sap_calidad', 'portal_sap_precios'],
        'acciones' => [
            ['titulo' => 'Consultar inventario SAP', 'icono' => 'bi-search', 'url' => '/modules/sap/inventario/', 'clave' => 'portal_sap'],
        ],
    ],
    'moldes' => [
        'titulo' => 'Moldes', 'descripcion' => 'Perfiles, registro, control y stock de moldes.',
        'icono' => 'bi-box-seam', 'url' => '/modules/planificacion/moldes/',
        'claves' => ['planificacion', 'control_moldes', 'stock_moldes'],
        'acciones' => [
            ['titulo' => 'Perfiles y Moldes', 'icono' => 'bi-rulers', 'url' => '/modules/planificacion/', 'clave' => 'planificacion'],
        ],
    ],
    'logistica' => [
        'titulo' => 'Logística', 'descripcion' => 'Salida de mercadería y formularios del área.',
        'icono' => 'bi-truck', 'url' => '/modules/operacion/logistica/',
        'claves' => ['logistica'],
        'acciones' => [
            ['titulo' => 'Salida de mercadería', 'icono' => 'bi-box-arrow-right', 'url' => '/modules/operacion/logistica/salida-mercaderia/'],
            ['titulo' => 'Formularios de Logística', 'icono' => 'bi-ui-checks', 'url' => 'https://solicitudes.faret.cl/app/formularios/', 'externo' => true],
        ],
    ],
    'insumos' => [
        'titulo' => 'Control de Insumos', 'descripcion' => 'Consumos, capturas por aprobar y stock preliminar.',
        'icono' => 'bi-box-seam', 'url' => '/modules/insumos/',
        'claves' => ['insumos'],
        'acciones' => [
            ['titulo' => 'Revisar consumos de insumos', 'icono' => 'bi-check2-square', 'url' => '/modules/insumos/'],
            ['titulo' => 'Stock de insumos', 'icono' => 'bi-boxes', 'url' => '/modules/insumos/stock/'],
        ],
    ],
    'trazabilidad_central' => [
        'titulo' => 'Trazabilidad Central', 'descripcion' => 'Ficha 360 de una NP, OT o NV y tablero de stock estimado, despacho y diferencias.',
        'icono' => 'bi-diagram-3-fill', 'url' => '/modules/trazabilidad/',
        'claves' => ['trazabilidad_central'],
        'acciones' => [
            ['titulo' => 'Buscar NP, OT o NV', 'icono' => 'bi-search', 'url' => '/modules/trazabilidad/'],
            ['titulo' => 'Tablero de trazabilidad', 'icono' => 'bi-speedometer2', 'url' => '/modules/trazabilidad/tablero/'],
            ['titulo' => 'Diferencias y alertas', 'icono' => 'bi-exclamation-diamond', 'url' => '/modules/trazabilidad/diferencias/'],
        ],
    ],
    'etiquetas_sap' => [
        'titulo' => 'Etiquetas SAP', 'descripcion' => 'Reimpresión de etiquetas de lote por lote o pre-ingreso.',
        'icono' => 'bi-qr-code', 'url' => '/modules/etiquetas/',
        'claves' => ['etiquetas_sap'],
        'acciones' => [
            ['titulo' => 'Reimprimir etiquetas de lote', 'icono' => 'bi-qr-code-scan', 'url' => '/modules/etiquetas/'],
        ],
    ],
    'desarrollo' => [
        'titulo' => 'Desarrollo', 'descripcion' => 'Solicitudes y seguimiento gráfico y estructural.',
        'icono' => 'bi-palette-fill', 'url' => '/modules/formularios/desarrollo/',
        'claves' => ['desarrollo'],
        'acciones' => [
            ['titulo' => 'Solicitudes de Desarrollo Gráfico', 'icono' => 'bi-palette', 'url' => '/modules/formularios/desarrollo/admin/'],
            ['titulo' => 'Solicitudes de Desarrollo Estructural', 'icono' => 'bi-bounding-box', 'url' => '/modules/formularios/desarrollo/solicitud-estructural/admin/'],
        ],
    ],
    'pilas_cartulina' => [
        'titulo' => 'Pilas Cartulina', 'descripcion' => 'Entrega y recepción firmada de pilas de cartulina por NP.',
        'icono' => 'bi-layers-fill', 'url' => '/modules/formularios/pilas-cartulina/',
        'claves' => ['pilas_cartulina'],
        'acciones' => [
            ['titulo' => 'Registrar entrega de pilas', 'icono' => 'bi-box-arrow-up', 'url' => '/modules/formularios/pilas-cartulina/entrega/'],
            ['titulo' => 'Recibir pilas pendientes', 'icono' => 'bi-pen', 'url' => '/modules/formularios/pilas-cartulina/recepcion/'],
        ],
    ],
    'prevencion_riesgos' => [
        'titulo' => 'Prevención de Riesgos', 'descripcion' => 'Inspección mensual de extintores y seguimiento.',
        'icono' => 'bi-shield-check', 'url' => '/modules/prevencion/',
        'claves' => ['prevencion_riesgos'],
        'acciones' => [
            ['titulo' => 'Panel de extintores', 'icono' => 'bi-fire', 'url' => '/modules/prevencion/extintores/admin/'],
        ],
    ],
    'desgaje' => [
        'titulo' => 'Desgaje', 'descripcion' => 'Registro y panel de producción de desgaje.',
        'icono' => 'bi-scissors', 'url' => '/modules/desgaje/',
        'claves' => ['desgaje'],
        'acciones' => [
            ['titulo' => 'Panel de desgaje', 'icono' => 'bi-table', 'url' => '/modules/desgaje/admin/'],
        ],
    ],
    'rrhh' => [
        'titulo' => 'RRHH', 'descripcion' => 'Guardias: registros de recorridos y usuarios.',
        'icono' => 'bi-people-fill', 'url' => '/modules/rrhh/',
        'claves' => ['rrhh'],
        'acciones' => [
            ['titulo' => 'Registros de guardias', 'icono' => 'bi-shield-check', 'url' => '/modules/rrhh/guardias/registros/'],
        ],
    ],
    'documentacion' => [
        'titulo' => 'Documentación Técnica', 'descripcion' => 'Biblioteca de documentos técnicos de los sistemas.',
        'icono' => 'bi-journal-text', 'url' => '/modules/documentacion/',
        'claves' => ['documentacion'],
        'acciones' => [],
    ],
];
