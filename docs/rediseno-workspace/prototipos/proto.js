// Prototipos de rediseño Workspace Faret. NO es código de producción. Todos los datos son FICTICIOS.
// Uso: index.html?p=A|B|C&tema=claro|oscuro&vista=inicio|inicio2|inicio0|tabla|form|login&nov=1&tour=1
(function () {
    'use strict';
    const q = new URLSearchParams(location.search);
    const P = (q.get('p') || 'C').toUpperCase();
    const TEMA = q.get('tema') || 'claro';
    const VISTA = q.get('vista') || 'inicio';
    document.documentElement.dataset.p = P;
    document.documentElement.dataset.tema = TEMA;

    // ---- Catálogo de módulos (una sola fuente para menú, aplicaciones, indicadores y acciones) ----
    const MODULOS = {
        logistica: { n: 'Logística', d: 'Salidas de mercadería y formularios', i: 'bi-truck', t: '#2f7ed8' },
        etiquetas_sap: { n: 'Etiquetas SAP', d: 'Reimpresión de etiquetas de lote', i: 'bi-qr-code', t: '#0f9d8a' },
        insumos: { n: 'Control de Insumos', d: 'Consumos, capturas y stock preliminar', i: 'bi-box-seam', t: '#d9822b' },
        desarrollo: { n: 'Desarrollo', d: 'Solicitudes gráficas y estructurales', i: 'bi-palette', t: '#8e5bd0' },
        mejora_continua: { n: 'Mejora Continua', d: 'No conformidades y seguimiento', i: 'bi-clipboard-check', t: '#c2415c' },
        pilas_cartulina: { n: 'Pilas Cartulina', d: 'Entrega y recepción firmada por NP', i: 'bi-layers', t: '#5f6f82' },
        portal_sap: { n: 'Portal SAP', d: 'Inventario, ventas y compras (solo lectura)', i: 'bi-diagram-2', t: '#1d5fa8' },
    };
    const USUARIOS = {
        inicio: { nombre: 'Camila Rojas', cargo: 'Jefa de Operaciones', ini: 'CR', mods: Object.keys(MODULOS) },
        inicio2: { nombre: 'Luis Pérez', cargo: 'Operador de Logística', ini: 'LP', mods: ['logistica', 'etiquetas_sap'] },
        inicio0: { nombre: 'Ana Soto', cargo: 'Cuenta nueva', ini: 'AS', mods: [] },
    };
    const U = USUARIOS[VISTA] || USUARIOS.inicio;
    const tiene = m => U.mods.includes(m);

    // Cada indicador, gráfico y acción declara su módulo: sin permiso no se genera (en producción, tampoco se consulta).
    const CUES = [
        { m: 'desarrollo', v: 12, t: 'Solicitudes pendientes', pie: 'Gráfico + Estructural', c: 'info', i: 'bi-hourglass-split' },
        { m: 'desarrollo', v: 3, t: 'Solicitudes urgentes', pie: 'Requieren atención hoy', c: 'critico', i: 'bi-exclamation-triangle' },
        { m: 'mejora_continua', v: 8, t: 'No conformidades abiertas', pie: '2 asignadas a ti', c: 'aviso', i: 'bi-exclamation-circle' },
        { m: 'insumos', v: 5, t: 'Capturas por aprobar', pie: 'Control de Insumos', c: 'aviso', i: 'bi-inbox' },
        { m: 'pilas_cartulina', v: 2, t: 'Pilas por recibir', pie: 'Pendientes de firma', c: 'info', i: 'bi-layers' },
    ];
    const ACCIONES = [
        { m: 'etiquetas_sap', t: 'Reimprimir etiqueta por lote', i: 'bi-qr-code-scan' },
        { m: 'etiquetas_sap', t: 'Imprimir un pre-ingreso completo', i: 'bi-printer' },
        { m: 'logistica', t: 'Nueva salida de mercadería', i: 'bi-plus-circle' },
        { m: 'logistica', t: 'Formularios de Logística', i: 'bi-ui-checks' },
        { m: 'insumos', t: 'Aprobar capturas de insumos', i: 'bi-check2-square' },
        { m: 'desarrollo', t: 'Nueva solicitud estructural', i: 'bi-bounding-box' },
        { m: 'portal_sap', t: 'Consultar stock de un artículo', i: 'bi-search' },
    ];
    const NOVEDADES = [
        { t: 'Etiquetas SAP ya está disponible', d: 'Reimprime etiquetas de lote desde un pre-ingreso o un lote, en formato Zebra 145 × 168 mm.', f: 'Hoy', mod: 'etiquetas_sap' },
        { t: 'Mantención programada del portal', d: 'Sábado de 22:00 a 23:00 h. El portal podría no estar disponible.', f: 'Ayer', mod: null },
        { t: 'Control de Insumos: campo NP', d: 'Las capturas y los consumos ahora registran el número de pedido.', f: 'Hace 3 días', mod: 'insumos' },
    ];
    const RECIENTES = [
        { m: 'logistica', t: 'Salida SM-000412', d: 'Cliente Ejemplo S.A. · registrada', f: 'Hace 20 min', i: 'bi-truck' },
        { m: 'etiquetas_sap', t: 'Pre-ingreso 9001', d: '21 etiquetas impresas', f: 'Hace 1 h', i: 'bi-printer' },
        { m: 'desarrollo', t: 'Solicitud DE-000231', d: 'Pasó a «En edición»', f: 'Hace 2 h', i: 'bi-palette' },
        { m: 'insumos', t: 'Captura aprobada', d: 'Adhesivo de prueba · 4 kg', f: 'Ayer', i: 'bi-box-seam' },
    ];

    const h = (s, ...v) => s.reduce((a, x, i) => a + x + (v[i] ?? ''), '');
    const saludo = () => { const hh = new Date().getHours(); return hh < 12 ? 'Buenos días' : hh < 20 ? 'Buenas tardes' : 'Buenas noches'; };
    const fecha = () => new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    // ---- Piezas ----
    function barra() {
        const marca = P === 'C' ? '' : h`<div class="marca"><i class="bi ${P === 'B' ? 'bi-grid-3x3-gap-fill' : 'bi-list'}"></i> Workspace Faret</div><span class="sep"></span>`;
        return h`<header class="barra">${marca}
            <span class="empresa" data-tour="empresa"><i class="bi bi-building"></i> FARET <i class="bi bi-chevron-down" style="font-size:10px"></i></span>
            <div class="buscar-global" data-tour="buscar"><i class="bi bi-search"></i> Buscar módulos, lotes, folios… <kbd>Ctrl K</kbd></div>
            <div class="acciones">
                <button class="icono-btn" title="Novedades y recorrido" data-tour="novedades" id="btnNov"><i class="bi bi-stars"></i><span class="punto"></span></button>
                <button class="icono-btn" title="Ayuda"><i class="bi bi-question-circle"></i></button>
                <button class="icono-btn" title="Tema claro u oscuro" data-tour="tema"><i class="bi ${TEMA === 'oscuro' ? 'bi-sun' : 'bi-moon'}"></i></button>
                <div class="usuario"><div class="avatar">${U.ini}</div><span>${U.nombre}<small>${U.cargo}</small></span></div>
            </div></header>`;
    }
    function nav(activo) {
        const links = U.mods.map(m => h`<a href="#" class="${activo === m ? 'activo' : ''}"><i class="bi ${MODULOS[m].i}"></i>${MODULOS[m].n}</a>`).join('');
        return h`<nav class="nav" data-tour="menu">
            <div class="logo"><span class="sello">WF</span><span>Workspace<small>FARET · INNPACK</small></span></div>
            <div class="grupo">Principal</div>
            <a href="#" class="${activo === 'inicio' ? 'activo' : ''}"><i class="bi bi-house"></i>Inicio</a>
            <div class="grupo">Mis aplicaciones</div>${links}
            <div class="pie"><i class="bi bi-life-preserver"></i> Soporte TI · anexo 000</div></nav>`;
    }
    const cues = () => CUES.filter(c => tiene(c.m)).map(c => h`<a href="#" class="cue ${c.c}"><span class="titulo">${c.t}</span><span class="valor">${c.v}</span><span class="pie"><i class="bi ${c.i}"></i>${c.pie}</span></a>`).join('');
    const apps = () => U.mods.map(m => { const n = CUES.filter(c => c.m === m && c.c !== 'ok').reduce((a, c) => a + c.v, 0);
        return h`<a href="#" class="app" style="--tinte:${MODULOS[m].t}"><span class="ico"><i class="bi ${MODULOS[m].i}"></i></span><div><b>${MODULOS[m].n}</b><span>${MODULOS[m].d}</span></div>${P === 'B' && n ? `<em class="globo">${n}</em>` : ''}</a>`; }).join('');
    const acciones = () => ACCIONES.filter(a => tiene(a.m)).slice(0, 6).map(a => h`<a href="#" class="accion"><i class="bi ${a.i}"></i>${a.t}<i class="bi bi-arrow-right-short"></i></a>`).join('');
    const novedades = () => h`<div class="tarjeta" data-tour="comunicados"><header><i class="bi bi-megaphone"></i> Comunicaciones <a href="#">Ver todas</a></header><ul class="lista">${
        NOVEDADES.filter(n => !n.mod || tiene(n.mod)).map(n => h`<li><i class="bi bi-dot"></i><div><b>${n.t}</b><small>${n.d}</small></div><span class="derecha">${n.f}</span></li>`).join('')}</ul></div>`;
    const recientes = () => h`<div class="tarjeta"><header><i class="bi bi-clock-history"></i> Mi actividad reciente <span class="muted">Solo tus registros</span></header><ul class="lista">${
        RECIENTES.filter(r => tiene(r.m)).map(r => h`<li><i class="bi ${r.i}"></i><div><b>${r.t}</b><small>${r.d}</small></div><span class="derecha">${r.f}</span></li>`).join('')}</ul></div>`;
    const ayuda = () => h`<div class="tarjeta"><header><i class="bi bi-life-preserver"></i> Soporte y ayuda</header><div class="cuerpo"><p class="muted" style="margin-bottom:12px">¿Necesitas acceso a otro módulo o tienes un problema? Escríbele a Soporte TI.</p><a class="btn" href="#"><i class="bi bi-envelope"></i> Solicitar acceso</a> <a class="btn fantasma" href="#" id="btnTour2"><i class="bi bi-signpost-2"></i> Ver recorrido</a></div></div>`;

    // Gráficos: una sola serie y un solo tono; el título nombra la serie (no requiere leyenda).
    function barras() {
        const d = [['Recibido', 5], ['En edición', 4], ['En revisión', 2], ['Aprobación', 1], ['Terminado', 9]], max = 10, W = 520, H = 190, x0 = 96;
        const filas = d.map(([n, v], i) => { const y = 14 + i * 34, w = (W - x0 - 40) * v / max;
            return `<text x="${x0 - 10}" y="${y + 15}" text-anchor="end">${n}</text><rect class="marca" x="${x0}" y="${y}" width="${w}" height="22" rx="3"><title>${n}: ${v} solicitudes</title></rect><text class="valor" x="${x0 + w + 8}" y="${y + 15}">${v}</text>`; }).join('');
        return h`<div class="tarjeta"><header><i class="bi bi-palette"></i> Solicitudes de Desarrollo por estado <a href="#">Ver panel</a></header><div class="cuerpo grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Solicitudes de Desarrollo por estado"><line class="rej" x1="${x0}" y1="6" x2="${x0}" y2="${H - 6}"/>${filas}</svg></div></div>`;
    }
    function linea() {
        const d = [['lun', 14], ['mar', 18], ['mié', 11], ['jue', 22], ['vie', 19], ['sáb', 6], ['dom', 3]], W = 520, H = 190, x0 = 34, y0 = 160, max = 24;
        const px = i => x0 + i * ((W - x0 - 16) / (d.length - 1)), py = v => y0 - v * (y0 - 14) / max;
        const rej = [0, 8, 16, 24].map(v => `<line class="rej" x1="${x0}" y1="${py(v)}" x2="${W - 8}" y2="${py(v)}"/><text x="${x0 - 8}" y="${py(v) + 4}" text-anchor="end">${v}</text>`).join('');
        const pts = d.map(([n, v], i) => `<circle class="punto" cx="${px(i)}" cy="${py(v)}" r="4.5"><title>${n}: ${v} consumos</title></circle><text x="${px(i)}" y="${H - 8}" text-anchor="middle">${n}</text>`).join('');
        return h`<div class="tarjeta"><header><i class="bi bi-box-seam"></i> Consumos de insumos, últimos 7 días <a href="#">Ver consumos</a></header><div class="cuerpo grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Consumos de insumos por día">${rej}<polyline class="linea" points="${d.map(([, v], i) => px(i) + ',' + py(v)).join(' ')}"/>${pts}<text class="valor" x="${px(3)}" y="${py(22) - 10}" text-anchor="middle">22</text></svg></div></div>`;
    }
    const graficos = () => (tiene('desarrollo') ? `<div class="col-6">${barras()}</div>` : '') + (tiene('insumos') ? `<div class="col-6">${linea()}</div>` : '');
    const cab = (titulo, sub, der = '') => h`<div class="cabecera"><div><h1>${titulo}</h1><p class="sub">${sub}</p></div><div class="derecha">${der}</div></div>`;

    // ---- Inicio según propuesta ----
    function inicio() {
        const hayCues = CUES.some(c => tiene(c.m)), hayGraf = tiene('desarrollo') || tiene('insumos');
        if (!U.mods.length) return cab(`${saludo()}, ${U.nombre.split(' ')[0]}`, fecha()) + h`<div class="vacio"><i class="bi bi-door-open"></i><div><b>Tu cuenta está lista, pero aún no tienes módulos asignados.</b><p class="muted">Pide a Soporte TI el acceso a las herramientas de tu área. Mientras tanto puedes revisar las comunicaciones y tu perfil.</p></div><a class="btn primario" href="#" style="margin-left:auto"><i class="bi bi-envelope"></i> Solicitar acceso</a></div><div class="rejilla seccion"><div class="col-7">${novedades()}</div><div class="col-5">${ayuda()}</div></div>`;
        if (P === 'A') return h`${cab(`${saludo()}, ${U.nombre.split(' ')[0]}`, hayCues ? 'Tienes <b>3 solicitudes urgentes</b> y 5 capturas de insumos por aprobar.' : 'Estas son tus herramientas de hoy.', `<span class="muted">${fecha()}</span>`)}
            <div class="barra-acciones" data-tour="acciones">${ACCIONES.filter(a => tiene(a.m)).slice(0, 5).map(a => `<a class="btn" href="#"><i class="bi ${a.i}"></i>${a.t}</a>`).join('')}</div>
            ${hayCues ? `<section class="seccion" data-tour="indicadores"><h2>Actividades</h2><div class="cues">${cues()}</div></section>` : ''}
            <div class="rejilla seccion"><div class="col-7"><section data-tour="apps"><h2 style="font-size:16px;font-weight:600;margin-bottom:8px">Mis aplicaciones</h2><div class="apps">${apps()}</div></section></div><div class="col-5">${novedades()}</div>
            ${graficos()}<div class="col-7">${recientes()}</div><div class="col-5">${ayuda()}</div></div>`;
        if (P === 'B') return h`<div style="text-align:center;padding-top:10px"><h1 style="font-size:22px;font-weight:600">${saludo()}, ${U.nombre.split(' ')[0]}</h1><p class="muted">${fecha()}</p></div>
            <section data-tour="apps"><div class="apps">${apps()}</div></section>
            ${hayCues ? `<section class="seccion" data-tour="indicadores"><h2>Mi tablero</h2><div class="cues">${cues()}</div></section>` : ''}
            <section class="seccion" data-tour="acciones"><h2>Acciones frecuentes</h2><div class="acciones-frecuentes">${acciones()}</div></section>
            <div class="rejilla seccion">${graficos()}<div class="col-7">${novedades()}</div><div class="col-5">${hayGraf ? recientes() : ayuda()}</div></div>`;
        return h`${cab(`${saludo()}, ${U.nombre.split(' ')[0]}`, `${fecha()} · ${U.cargo}`, `<a class="btn" href="#"><i class="bi bi-sliders"></i> Personalizar</a>`)}
            ${hayCues ? `<section data-tour="indicadores"><div class="seccion" style="margin-top:0"><h2><i class="bi bi-bell"></i> Requiere tu atención</h2></div><div class="cues">${cues()}</div></section>` : ''}
            <section class="seccion" data-tour="apps"><h2><i class="bi bi-grid"></i> Mis aplicaciones</h2><div class="apps">${apps()}</div></section>
            <section class="seccion" data-tour="acciones"><h2><i class="bi bi-lightning-charge"></i> Acciones frecuentes</h2><div class="acciones-frecuentes">${acciones()}</div></section>
            <div class="rejilla seccion">${graficos()}<div class="col-7">${novedades()}</div><div class="col-5">${hayGraf ? recientes() : ayuda()}</div>${hayGraf ? '' : `<div class="col-7">${recientes()}</div>`}</div>`;
    }

    // ---- Tabla ----
    function tabla() {
        const est = { Registrada: 'info', Despachada: 'ok', Anulada: 'critico', 'Por revisar': 'aviso' }, ico = { info: 'bi-circle', ok: 'bi-check-circle', critico: 'bi-x-circle', aviso: 'bi-exclamation-circle' };
        const clientes = ['Cliente Ejemplo S.A.', 'Demo Alimentos Ltda.', 'Prueba Vinos SpA', 'Ficticia Cosmética S.A.', 'Muestra Farma Ltda.'];
        const estados = ['Registrada', 'Despachada', 'Despachada', 'Por revisar', 'Despachada', 'Anulada', 'Despachada', 'Registrada', 'Despachada', 'Despachada', 'Por revisar', 'Despachada'];
        const filas = estados.map((e, i) => h`<tr class="${i === 1 ? 'sel' : ''}"><td><input type="checkbox" ${i === 1 ? 'checked' : ''}></td><td><a href="#">SM-000${412 - i}</a></td><td class="num">${String(3 - Math.floor(i / 4)).padStart(2, '0')}-12-2026</td><td>${i % 3 ? 'FARET' : 'INNPACK'}</td><td>${clientes[i % 5]}</td><td class="num">${90000 + i * 137}</td><td>AB-CD-${10 + i}</td><td class="der num">${(12 + i * 3).toLocaleString('es-CL')}</td><td><span class="insignia ${est[e]}"><i class="bi ${ico[est[e]]}"></i>${e}</span></td><td class="der"><i class="bi bi-three-dots muted"></i></td></tr>`).join('');
        const der = h`<a class="btn" href="#"><i class="bi bi-file-earmark-excel"></i> Excel</a><a class="btn" href="#"><i class="bi bi-printer"></i> Imprimir</a><a class="btn primario" href="#"><i class="bi bi-plus-lg"></i> Nueva salida</a>`;
        return h`<div class="migas">Inicio <i class="bi bi-chevron-right"></i> Logística <i class="bi bi-chevron-right"></i> Salida de Mercadería</div>
            ${cab('Salida de Mercadería', '128 registros · datos ficticios', der)}
            <div class="panel-control"><div class="buscador"><i class="bi bi-search"></i><span class="faceta">Estado: vigentes <i class="bi bi-x"></i></span><span class="faceta">Diciembre 2026 <i class="bi bi-x"></i></span><span>Buscar folio, cliente o guía…</span></div>
                <a class="btn" href="#"><i class="bi bi-funnel"></i> Filtros</a><a class="btn" href="#"><i class="bi bi-collection"></i> Agrupar</a>
                <div class="derecha"><span>1–12 de 128</span><div class="conmutador"><span class="on"><i class="bi bi-list-ul"></i></span><span><i class="bi bi-kanban"></i></span><span><i class="bi bi-bar-chart"></i></span></div></div></div>
            <div class="tabla-caja"><table class="datos"><thead><tr><th style="width:36px"><input type="checkbox"></th><th>Folio</th><th>Fecha</th><th>Empresa</th><th>Cliente</th><th>Guía</th><th>Patente</th><th class="der">Bultos</th><th>Estado</th><th></th></tr></thead><tbody>${filas}</tbody></table>
            <div class="pie-tabla"><span>1 seleccionada</span><span>·</span><span>Filas por página: 25</span><div class="paginas"><span><i class="bi bi-chevron-left"></i></span><span class="on">1</span><span>2</span><span>3</span><span>…</span><span>11</span><span><i class="bi bi-chevron-right"></i></span></div></div></div>`;
    }

    // ---- Formulario ----
    function form() {
        const c = (l, v, o = {}) => h`<div class="campo ${o.cls || ''}"><label>${l}${o.req ? ' <b>*</b>' : ''}</label>${o.sel ? `<select><option>${v}</option></select>` : o.area ? `<textarea>${v}</textarea>` : `<input value="${v}" ${o.ph ? `placeholder="${o.ph}"` : ''}>`}${o.ayuda ? `<div class="ayuda">${o.ayuda}</div>` : ''}</div>`;
        return h`<div class="migas">Inicio <i class="bi bi-chevron-right"></i> Logística <i class="bi bi-chevron-right"></i> Salida de Mercadería <i class="bi bi-chevron-right"></i> Nueva</div>
            ${cab('Nueva salida de mercadería', 'Borrador · folio SM-000413 (se asigna al guardar)', `<a class="btn" href="#"><i class="bi bi-x-lg"></i> Descartar</a><a class="btn" href="#">Guardar borrador</a><a class="btn primario" href="#"><i class="bi bi-check-lg"></i> Registrar salida</a>`)}
            <div class="form-caja"><div class="pasos"><b>SM-000413</b><div class="derecha"><span class="paso on">Borrador</span><span class="paso">Registrada</span><span class="paso">Despachada</span></div></div>
            <div class="form-cuerpo"><h3>Datos generales</h3><div class="campos">
                ${c('Empresa', 'FARET', { sel: 1, req: 1 })}${c('Fecha de salida', '03-12-2026', { req: 1 })}${c('Tipo de salida', 'Despacho a cliente', { sel: 1 })}
                ${c('Cliente', 'Cliente Ejemplo S.A.', { req: 1, cls: 'doble', ayuda: 'Escribe para buscar entre los clientes registrados.' })}${c('Guía de despacho', '', { req: 1, cls: 'error', ayuda: 'Indica el número de guía.', ph: 'Ej.: 90412' })}</div>
                <h3>Transporte</h3><div class="campos">${c('Transportista', 'Transportes Demo Ltda.')}${c('Patente', 'AB-CD-10')}${c('Conductor', 'Conductor de prueba')}</div>
                <h3>Detalle</h3><div class="campos">${c('Bultos', '12')}${c('Pallets', '2')}${c('Destino', 'Bodega del cliente (ficticia)')}${c('Observaciones', 'Entrega en horario de mañana. Datos de ejemplo.', { area: 1, cls: 'ancho' })}</div></div>
            <div class="form-pie"><a class="btn primario" href="#"><i class="bi bi-check-lg"></i> Registrar salida</a><a class="btn" href="#">Guardar borrador</a><span class="muted"><i class="bi bi-shield-check"></i> Queda registrado a tu nombre: ${U.nombre}</span></div></div>`;
    }

    function login() {
        return h`<div class="login"><div class="lado"><div style="display:flex;gap:10px;align-items:center;font-weight:600;color:#fff"><span class="avatar" style="border-radius:7px;background:#1d5fa8">WF</span> Workspace · FARET · INNPACK</div>
            <div><h1>Un solo lugar para operar.</h1><p style="max-width:420px">Logística, calidad, planificación, SAP y formularios corporativos, con acceso según tu rol.</p></div><small style="opacity:.6">Uso interno. Acceso registrado.</small></div>
            <div class="form"><div class="caja"><h2>Iniciar sesión</h2><p class="muted">Ingresa con tu cuenta corporativa.</p><div class="campo"><label>Usuario</label><input value="usuario.ejemplo"></div><div class="campo"><label>Contraseña</label><input type="password" value="••••••••••"></div><a class="btn primario" href="#">Ingresar</a><p class="muted" style="margin-top:16px;font-size:12.5px">¿Problemas para ingresar? Soporte TI · <a href="#">Formularios públicos</a></p></div></div></div>`;
    }

    // ---- Aviso de novedades + recorrido guiado (mismo patrón que FPM: una vez por versión, pasos solo si el elemento existe) ----
    const PASOS = [
        { s: '[data-tour="indicadores"]', t: 'Lo que requiere tu atención', d: 'Solo ves indicadores de los módulos que tienes asignados. Cada tarjeta abre el listado ya filtrado.' },
        { s: '[data-tour="apps"]', t: 'Tus aplicaciones', d: 'Aquí están todas tus herramientas. Es la misma lista del menú lateral.' },
        { s: '[data-tour="acciones"]', t: 'Acciones frecuentes', d: 'Atajos a las tareas que más se usan en tus módulos.' },
        { s: '[data-tour="buscar"]', t: 'Buscador', d: 'Encuentra un módulo, un lote o un folio desde cualquier página.' },
        { s: '[data-tour="tema"]', t: 'Tema claro u oscuro', d: 'Elige el que prefieras; queda guardado en tu equipo.' },
    ];
    function aviso() {
        const capa = document.createElement('div'); capa.className = 'capa';
        capa.innerHTML = h`<div class="aviso-nov" role="dialog" aria-modal="true"><div class="franja"></div><div class="dentro"><span class="insignia info"><i class="bi bi-stars"></i> Novedades</span>
            <h2>Workspace tiene un nuevo inicio</h2><p class="muted">Tu página principal ahora se adapta a tus módulos:</p>
            <ul><li><i class="bi bi-check-circle-fill"></i>Indicadores y pendientes solo de tus áreas.</li><li><i class="bi bi-check-circle-fill"></i>Todas tus aplicaciones y acciones frecuentes en un solo lugar.</li>${tiene('etiquetas_sap') ? '<li><i class="bi bi-check-circle-fill"></i>Nuevo módulo Etiquetas SAP.</li>' : ''}<li><i class="bi bi-check-circle-fill"></i>Tema claro u oscuro, a tu elección.</li></ul>
            <div class="botones"><button class="btn" id="novCerrar">Ahora no</button><button class="btn primario" id="novTour"><i class="bi bi-signpost-2"></i> Ver recorrido</button></div></div></div>`;
        document.body.appendChild(capa);
        capa.querySelector('#novCerrar').onclick = () => capa.remove();
        capa.querySelector('#novTour').onclick = () => { capa.remove(); recorrido(0); };
    }
    function recorrido(n) {
        document.querySelectorAll('.anillo,.globo-tour').forEach(e => e.remove());
        const pasos = PASOS.filter(p => { const e = document.querySelector(p.s); return e && e.getBoundingClientRect().width > 0; });
        const p = pasos[n]; if (!p) return;
        const el = document.querySelector(p.s); el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        const an = document.createElement('div'); an.className = 'anillo';
        Object.assign(an.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
        const g = document.createElement('div'); g.className = 'globo-tour';
        g.innerHTML = h`<b>${p.t}</b><span class="muted">${p.d}</span><div class="botones"><span class="muted">${n + 1} de ${pasos.length}</span><button class="btn" id="tSalir">Salir</button><button class="btn primario" id="tSig">${n + 1 < pasos.length ? 'Siguiente' : 'Terminar'}</button></div>`;
        document.body.append(an, g);
        const abajo = r.bottom + 190 < innerHeight;
        Object.assign(g.style, { left: Math.max(12, Math.min(r.left, innerWidth - 340)) + 'px', top: (abajo ? r.bottom + 16 : Math.max(12, r.top - g.offsetHeight - 16)) + 'px' });
        g.querySelector('#tSalir').onclick = () => { an.remove(); g.remove(); };
        g.querySelector('#tSig').onclick = () => (n + 1 < pasos.length ? recorrido(n + 1) : (an.remove(), g.remove()));
    }

    // ---- Montaje ----
    const app = document.getElementById('app');
    if (VISTA === 'login') { app.innerHTML = login(); }
    else {
        const activo = VISTA.startsWith('inicio') ? 'inicio' : 'logistica';
        const cuerpo = VISTA === 'tabla' ? tabla() : VISTA === 'form' ? form() : inicio();
        app.innerHTML = `<div class="shell">${P === 'C' ? nav(activo) + barra() : barra() + nav(activo)}<main class="contenido">${cuerpo}</main></div>`;
        document.getElementById('btnNov').onclick = aviso;
        const b2 = document.getElementById('btnTour2'); if (b2) b2.onclick = e => { e.preventDefault(); recorrido(0); };
        if (q.get('nov')) aviso();
        if (q.get('tour')) recorrido(Number(q.get('tour')) - 1);
    }
    const destino = document.querySelector('.contenido');
    if (destino) destino.insertAdjacentHTML('beforeend', '<div class="ficticio">Prototipo · todos los datos son ficticios</div>');
})();
