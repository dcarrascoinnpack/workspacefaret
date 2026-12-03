<?php

/*
 * Aviso "Novedades de la versión" (modal que se muestra UNA vez por usuario y versión al entrar a Operación).
 *
 * Al publicar una actualización: cambiar 'id' (p. ej. la fecha) y revisar 'slides' (máximo 3 ventanas).
 * Cada punto puede llevar 'modulo' (clave de config/modulos.php): solo lo ve quien tenga acceso a ese módulo.
 * Sin 'modulo' lo ve todo usuario autenticado. Una ventana sin puntos visibles no se muestra.
 * 'recorrido': pasos del recorrido guiado (assets/js/recorrido.js); ver más abajo.
 * Para volver a verlo en pruebas: localStorage.removeItem('ws_novedades_visto_<idUsuario>') desde la consola.
 */

return [
    'id' => '2026-12-10',
    'slides' => [
        [
            'titulo' => 'Workspace tiene un nuevo aspecto',
            'icono' => 'bi-stars',
            'puntos' => [
                ['t' => 'Tu inicio ahora se adapta a tus módulos: verás solo los indicadores, aplicaciones y acciones de tus áreas.'],
                ['t' => 'Menú lateral, barra superior y pantallas con un diseño más limpio. Puedes elegir tema claro u oscuro con el botón de la barra.'],
                ['t' => 'Nada cambia en la forma de trabajar: los formularios, estados y colores de cada módulo siguen igual.'],
            ],
        ],
        [
            'titulo' => 'Etiquetas SAP',
            'icono' => 'bi-qr-code',
            'puntos' => [
                ['modulo' => 'etiquetas_sap', 't' => 'Nuevo módulo para reimprimir etiquetas de lote: busca por lote o por pre-ingreso y genera el PDF para la Zebra.'],
                ['modulo' => 'etiquetas_sap', 't' => 'El código QR de la etiqueta contiene el lote; puedes escanearlo para volver a buscarla.'],
            ],
        ],
    ],
    // Recorrido guiado (botón «Ver recorrido» del aviso). Cada paso apunta a un elemento de la página de inicio;
    // si el elemento no existe para el usuario (por permisos), el paso se omite. 'modulo' es opcional.
    'recorrido' => [
        ['selector' => '[data-recorrido="indicadores"]', 'titulo' => 'Lo que requiere tu atención', 't' => 'Indicadores de tus módulos. Cada tarjeta abre el listado correspondiente.'],
        ['selector' => '[data-recorrido="apps"]', 'titulo' => 'Tus aplicaciones', 't' => 'Todas tus herramientas en un solo lugar. Son las mismas del menú lateral.'],
        ['selector' => '[data-recorrido="acciones"]', 'titulo' => 'Acciones frecuentes', 't' => 'Atajos a las tareas más usadas de tus módulos.'],
        ['selector' => '[data-recorrido="resumen"]', 'titulo' => 'Resumen de tus módulos', 't' => 'Gráficos y totales de las áreas a las que tienes acceso.'],
        ['selector' => '[data-recorrido="comunicados"]', 'titulo' => 'Comunicaciones', 't' => 'Avisos publicados por administración para ti o para toda la empresa.'],
        ['selector' => '#sidebarToggle', 'titulo' => 'Menú lateral', 't' => 'Con este botón puedes plegar el menú para ganar espacio, o abrirlo en el teléfono.'],
        ['selector' => '[data-recorrido="tema"]', 'titulo' => 'Tema claro u oscuro', 't' => 'Elige el que prefieras. Queda guardado en este equipo.'],
    ],
];
