// Control de Insumos - Control de stock: articulos SAP de un grupo (20 por pagina, filtrados y paginados en el servidor)
// con su stock actual por bodega, cruzados con los consumos registrados en Workspace. Solo lectura.
(function () {
    'use strict';
    const { sap, el, num, fecha, fechaHora, alerta, filaVacia, modal, badge } = window.Ins;
    const $ = id => document.getElementById(id);

    const COLUMNAS = 10;
    const CLAVE = 'ins-stock-filtros';
    const tbody = $('tbodyStock');
    const aviso = $('alertaStock');
    const sEmpresa = $('sEmpresa');
    const sGrupo = $('sGrupo');
    const sTexto = $('sTexto');
    const sConStock = $('sConStock');

    let grupos = {};         // codigo -> nombre, de la empresa elegida
    let actual = null;       // filtros de la ultima consulta
    let pagina = 1;
    let cargando = false;

    function guardarFiltros() {
        try {
            localStorage.setItem(CLAVE, JSON.stringify({ empresa: sEmpresa.value, grupo: sGrupo.value, conStock: sConStock.checked }));
        } catch (e) { /* opcional */ }
    }

    function leerFiltrosGuardados() {
        try { return JSON.parse(localStorage.getItem(CLAVE) || 'null') || {}; } catch (e) { return {}; }
    }

    async function cargarGrupos(preferido) {
        sGrupo.replaceChildren(el('option', { value: '', text: 'Cargando…' }));
        sGrupo.disabled = true;
        try {
            const r = await sap('grupos', { empresa: sEmpresa.value });
            grupos = {};
            r.grupos.forEach(g => { grupos[g.codigo] = g.nombre; });
            sGrupo.replaceChildren(el('option', { value: '', text: 'Selecciona…' }),
                ...r.grupos.map(g => el('option', { value: g.codigo, text: g.nombre + ' (' + g.codigo + ')' })));
            if (preferido && grupos[preferido]) sGrupo.value = preferido;
            else {
                // Por defecto, el grupo de insumos de la empresa (los codigos difieren entre FARET e INNPACK).
                const insumos = r.grupos.find(g => g.nombre.trim().toUpperCase() === 'INSUMOS');
                if (insumos) sGrupo.value = insumos.codigo;
            }
        } catch (err) {
            sGrupo.replaceChildren(el('option', { value: '', text: '—' }));
            alerta(aviso, 'No se pudieron leer los grupos de SAP: ' + err.message);
        } finally {
            sGrupo.disabled = false;
        }
    }

    function celdaNum(valor, extra) {
        return el('td', { style: 'text-align:right;white-space:nowrap;' + (extra || ''), text: num(valor) });
    }

    async function verUbicaciones(empresa, a) {
        const cont = el('div', {}, [el('p', { class: 'pr-muted', text: 'Consultando SAP…' })]);
        modal({ titulo: a.itemCode, descripcion: a.itemName, contenido: cont, ancho: 620 });
        try {
            const d = await sap('stock', { empresa, item: a.itemCode });
            const filas = d.ubicaciones.length
                ? d.ubicaciones.map(u => el('tr', {}, [el('td', { text: u.bodega }), el('td', { text: u.ubicacion }), celdaNum(u.cantidad)]))
                : [el('tr', {}, [el('td', { colspan: '3', class: 'admin-empty', text: 'SAP no informa ubicaciones para este artículo.' })])];
            cont.replaceChildren(
                el('p', { class: 'pr-muted', text: 'Leído de SAP el ' + fechaHora(d.consultadoEn) + '.' }),
                el('div', { class: 'admin-table-wrap' }, [el('table', { class: 'admin-table', style: 'min-width:0;' }, [
                    el('thead', {}, [el('tr', {}, [el('th', { text: 'Bodega' }), el('th', { text: 'Ubicación' }),
                        el('th', { style: 'text-align:right;', text: 'Cantidad' })])]),
                    el('tbody', {}, filas)
                ])])
            );
        } catch (err) {
            cont.replaceChildren(el('p', { class: 'pr-muted', text: err.message }));
        }
    }

    function filasArticulo(empresa, a) {
        const bodegas = a.bodegas.length ? a.bodegas : [null];
        const notas = [];
        if (a.capturasPorAprobar) notas.push(badge(num(a.cantidadPorAprobar) + ' por aprobar (' + a.capturasPorAprobar + ')', 'warning'));
        if (a.ultimoConsumo) notas.push(el('small', { class: 'pr-muted', text: 'Último consumo ' + fecha(a.ultimoConsumo) }));
        if (a.sinCantidades) notas.push(badge('SAP no informó cantidades', 'danger'));

        return bodegas.map((b, i) => {
            const primera = i === 0;
            const pendientes = b ? b.pendientesSap : 0;
            return el('tr', {}, [
                el('td', { style: 'white-space:nowrap;', text: primera ? a.itemCode : '' }),
                el('td', {}, primera ? [el('div', { text: a.itemName }), notas.length ? el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;' }, notas) : null] : []),
                el('td', { text: primera ? (grupos[a.grupoCodigo] || a.grupoCodigo) : '' }),
                el('td', { text: primera ? (a.unidad || '—') : '' }),
                el('td', { text: b ? b.bodega : '—' }),
                celdaNum(a.sinCantidades ? null : (b ? b.stockSap : 0)),
                celdaNum(b ? b.registrados : 0),
                celdaNum(pendientes, pendientes ? 'font-weight:600;' : ''),
                celdaNum(b ? b.preliminar : (a.sinCantidades ? null : 0), 'font-weight:600;'),
                el('td', {}, primera ? [window.Ins.botonIcono('Ubicaciones en SAP', 'bi-geo-alt', () => verUbicaciones(empresa, a))] : [])
            ]);
        });
    }

    async function listar(nuevaPagina) {
        if (cargando || !actual) return;
        cargando = true;
        pagina = nuevaPagina;
        alerta(aviso, '');
        $('btnActualizar').disabled = true;
        filaVacia(tbody, COLUMNAS, 'Consultando SAP…');
        try {
            const r = await sap('listar', {
                empresa: actual.empresa, grupo: actual.grupo, texto: actual.texto, conStock: actual.conStock ? '1' : '', pagina
            });
            if (!r.items.length) {
                filaVacia(tbody, COLUMNAS, pagina > 1 ? 'No hay más artículos.' : 'SAP no tiene artículos con esos filtros.');
            } else {
                tbody.replaceChildren(...r.items.flatMap(a => filasArticulo(actual.empresa, a)));
            }
            const desde = (pagina - 1) * r.porPagina + (r.items.length ? 1 : 0);
            $('resumenStock').textContent = (grupos[actual.grupo] || actual.grupo) + ' · ' + actual.empresa
                + (r.items.length ? ' · artículos ' + desde + '–' + (desde + r.items.length - 1) : '')
                + ' · Stock SAP consultado el ' + fechaHora(r.consultadoEn);
            $('paginador').hidden = pagina === 1 && !r.hayMas;
            $('btnAnterior').disabled = pagina === 1;
            $('btnSiguiente').disabled = !r.hayMas || pagina >= 40;
            $('txtPagina').textContent = 'Página ' + pagina;
        } catch (err) {
            filaVacia(tbody, COLUMNAS, '—');
            alerta(aviso, err.message);
        } finally {
            cargando = false;
            $('btnActualizar').disabled = false;
        }
    }

    $('filtrosStock').addEventListener('submit', e => {
        e.preventDefault();
        const texto = sTexto.value.trim();
        if (!sGrupo.value) return alerta(aviso, 'Selecciona un grupo SAP.');
        if (texto && texto.length < 3) return alerta(aviso, 'La búsqueda debe tener al menos 3 caracteres.');
        actual = { empresa: sEmpresa.value, grupo: sGrupo.value, texto, conStock: sConStock.checked };
        guardarFiltros();
        listar(1);
    });

    sEmpresa.addEventListener('change', () => { guardarFiltros(); cargarGrupos(''); });
    $('btnActualizar').addEventListener('click', () => listar(pagina));
    $('btnAnterior').addEventListener('click', () => listar(Math.max(1, pagina - 1)));
    $('btnSiguiente').addEventListener('click', () => listar(pagina + 1));

    const previos = leerFiltrosGuardados();
    if (previos.empresa === 'FARET' || previos.empresa === 'INNPACK') sEmpresa.value = previos.empresa;
    sConStock.checked = !!previos.conStock;
    cargarGrupos(previos.grupo);
})();
