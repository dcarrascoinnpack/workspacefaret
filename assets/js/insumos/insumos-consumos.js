// Control de Insumos - Registro de consumos: capturas de planta (aprobar/editar/rechazar) y consumos registrados
// (salidas: editar/anular/marcar en SAP). Depende de insumos-comun.js.
(function () {
    'use strict';
    const { el, num, fechaHora, fecha, badge, botonIcono, alerta, filaVacia, modal, api } = Ins;

    const estados = {
        capturas: [['PENDIENTE', 'Pendientes'], ['APROBADA', 'Aprobadas'], ['RECHAZADA', 'Rechazadas'], ['', 'Todas']],
        salidas: [['REGISTRADA', 'Registradas'], ['ANULADA', 'Anuladas'], ['', 'Todas']]
    };

    let tab = 'capturas';
    let pagina = 1;
    const porPagina = 25;
    const catalogo = {};        // empresa -> insumos (para registrar a mano)
    const bodegasUsadas = {};   // insumoId -> bodegas con stock base

    const aviso = document.getElementById('alertaConsumos');
    const thead = document.getElementById('theadConsumos');
    const tbody = document.getElementById('tbodyConsumos');
    const pag = document.getElementById('paginacionConsumos');
    const fEstado = document.getElementById('fEstado');

    function llenarEstados() {
        fEstado.replaceChildren(...estados[tab].map(([v, t]) => el('option', { value: v, text: t })));
    }

    function filtros() {
        return {
            empresa: document.getElementById('fEmpresa').value,
            texto: document.getElementById('fTexto').value.trim(),
            desde: document.getElementById('fDesde').value,
            hasta: document.getElementById('fHasta').value,
            estado: fEstado.value,
            np: document.getElementById('fNp').value.trim(),
            pagina, porPagina
        };
    }

    function cabecera(columnas) {
        thead.replaceChildren(el('tr', {}, columnas.map(c => el('th', { text: c }))));
    }

    function celdaInsumo(x) {
        return el('td', {}, [el('strong', { text: x.descripcion }), el('div', { class: 'pr-muted', text: x.itemCode })]);
    }

    function celdaNp(x) {
        return el('td', { style: 'white-space:nowrap;', text: x.np || '—' });
    }

    function celdaCantidad(x) {
        return el('td', { style: 'text-align:right;white-space:nowrap;', text: num(x.cantidad) + (x.unidad ? ' ' + x.unidad : '') });
    }

    async function cargar() {
        const cols = tab === 'capturas'
            ? ['Recibida', 'Empresa', 'NP', 'Insumo', 'Cantidad', 'Operador', 'Observación', 'Estado', '']
            : ['Folio', 'Fecha', 'Empresa', 'NP', 'Insumo', 'Bodega', 'Cantidad', 'Operador', 'Estado', ''];
        cabecera(cols);
        filaVacia(tbody, cols.length, 'Cargando…');
        try {
            const res = await api(tab, { query: filtros() });
            pintar(res, cols.length);
            paginar(res);
        } catch (err) {
            filaVacia(tbody, cols.length, 'No se pudo cargar.');
            alerta(aviso, err.message);
        }
        actualizarPendientes();
    }

    function pintar(res, ncols) {
        if (!res.items.length) {
            filaVacia(tbody, ncols, tab === 'capturas' ? 'No hay capturas con estos filtros.' : 'No hay consumos con estos filtros.');
            return;
        }
        tbody.replaceChildren(...res.items.map(x => tab === 'capturas' ? filaCaptura(x) : filaSalida(x)));
    }

    function filaCaptura(c) {
        const acciones = el('div', { class: 'admin-row-actions' }, [
            Ins.puedeGestionar && c.estado === 'PENDIENTE' ? botonIcono('Aprobar', 'bi-check2-circle', () => aprobar(c)) : null,
            Ins.puedeGestionar && c.estado === 'PENDIENTE' ? botonIcono('Editar', 'bi-pencil', () => editarCaptura(c)) : null,
            Ins.puedeGestionar && c.estado === 'PENDIENTE' ? botonIcono('Rechazar', 'bi-x-circle', () => rechazar(c), true) : null,
            botonIcono('Historial', 'bi-clock-history', () => Ins.verHistorial('CAPTURA', c.id, c.descripcion))
        ]);
        return el('tr', { class: c.estado === 'RECHAZADA' ? 'admin-row-anulado' : null }, [
            el('td', { text: fechaHora(c.creadoEn) }),
            el('td', { text: c.empresa }),
            celdaNp(c),
            celdaInsumo(c),
            celdaCantidad(c),
            el('td', { text: c.operador }),
            el('td', { text: c.estado === 'RECHAZADA' && c.motivoRechazo ? 'Rechazo: ' + c.motivoRechazo : (c.observacion || '—') }),
            el('td', {}, [Ins.estadoCaptura(c)]),
            el('td', {}, [acciones])
        ]);
    }

    function filaSalida(s) {
        const editable = Ins.puedeGestionar && s.estado === 'REGISTRADA' && !s.absorbidaBaseId;
        const acciones = el('div', { class: 'admin-row-actions' }, [
            editable ? botonIcono('Editar', 'bi-pencil', () => editarSalida(s)) : null,
            editable ? botonIcono(s.contabilizadaSap ? 'Quitar marca «en SAP»' : 'Marcar como contabilizado en SAP', s.contabilizadaSap ? 'bi-bookmark-x' : 'bi-bookmark-check', () => contabilizar(s)) : null,
            editable ? botonIcono('Anular', 'bi-slash-circle', () => anular(s), true) : null,
            botonIcono('Historial', 'bi-clock-history', () => Ins.verHistorial('SALIDA', s.id, s.folio + ' · ' + s.descripcion))
        ]);
        const operador = (s.operador || '—') + (s.capturaId ? ' (captura #' + s.capturaId + ')' : '');
        return el('tr', { class: s.estado === 'ANULADA' ? 'admin-row-anulado' : null, title: s.estado === 'ANULADA' && s.motivoAnulacion ? 'Anulado: ' + s.motivoAnulacion : null }, [
            el('td', { text: s.folio, style: 'white-space:nowrap;' }),
            el('td', { text: fecha(s.fechaSalida), style: 'white-space:nowrap;' }),
            el('td', { text: s.empresa }),
            celdaNp(s),
            celdaInsumo(s),
            el('td', { text: s.bodega }),
            celdaCantidad(s),
            el('td', { text: operador }),
            el('td', {}, [Ins.estadoSalida(s), s.referenciaSap ? el('div', { class: 'pr-muted', text: 'SAP: ' + s.referenciaSap }) : null]),
            el('td', {}, [acciones])
        ]);
    }

    function paginar(res) {
        const paginas = Math.max(1, Math.ceil(res.total / res.porPagina));
        const desde = res.total === 0 ? 0 : (res.pagina - 1) * res.porPagina + 1;
        const hasta = Math.min(res.total, res.pagina * res.porPagina);
        pag.replaceChildren(
            el('span', { text: 'Mostrando ' + desde + '–' + hasta + ' de ' + res.total }),
            el('div', { class: 'admin-row-actions' }, [
                Ins.boton('Anterior', 'bi-chevron-left', () => { pagina--; cargar(); }),
                el('span', { text: 'Página ' + res.pagina + ' de ' + paginas }),
                Ins.boton('Siguiente', 'bi-chevron-right', () => { pagina++; cargar(); })
            ])
        );
        const [ant, , sig] = pag.querySelectorAll('.admin-row-actions > *');
        ant.disabled = res.pagina <= 1;
        sig.disabled = res.pagina >= paginas;
    }

    async function actualizarPendientes() {
        try {
            const res = await api('capturas', { query: { estado: 'PENDIENTE', porPagina: 25, pagina: 1 } });
            const b = document.getElementById('cuentaPendientes');
            b.textContent = res.total;
            b.style.display = res.total > 0 ? '' : 'none';
        } catch (e) { /* el contador es informativo */ }
    }

    async function bodegasDe(insumoId) {
        if (!bodegasUsadas[insumoId]) {
            try {
                const filas = await api('stock', { query: { insumoId } });
                bodegasUsadas[insumoId] = filas.map(f => f.bodega);
            } catch (e) {
                bodegasUsadas[insumoId] = [];
            }
        }
        return bodegasUsadas[insumoId];
    }

    async function insumosDe(empresa) {
        if (!catalogo[empresa]) catalogo[empresa] = await api('insumos', { query: { empresa } });
        return catalogo[empresa];
    }

    // ---------- Acciones sobre capturas ----------

    async function aprobar(c) {
        const bodegas = await bodegasDe(c.insumoId);
        const clave = Ins.uuid();   // se mantiene en reintentos del mismo modal: no duplica
        modal({
            titulo: 'Aprobar captura',
            descripcion: (c.np ? 'NP ' + c.np + ' · ' : '') + c.descripcion + ' · ' + num(c.cantidad) + ' ' + (c.unidad || '') + ' · ' + c.operador,
            campos: [
                { id: 'bodega', label: 'Bodega SAP', requerido: true, valor: bodegas[0] || 'Bodega11', lista: bodegas.length ? bodegas : ['Bodega11'], max: 8, ayuda: 'Código de bodega SAP de la que salió el insumo.' },
                { id: 'cantidad', label: 'Cantidad aprobada (' + (c.unidad || 'unidad SAP') + ')', requerido: true, numero: true, valor: String(c.cantidad).replace('.', ',') },
                { id: 'fecha', label: 'Fecha del consumo', tipo: 'date', requerido: true, valor: Ins.aISO(c.creadoEn), maxFecha: Ins.hoyISO() }
            ],
            textoBoton: 'Aprobar y registrar consumo',
            alEnviar: async v => {
                const s = await api('capturas/' + c.id + '/aprobar', { metodo: 'POST', cuerpo: { claveEnvio: clave, bodega: v.bodega, cantidad: v.cantidad, fechaSalida: v.fecha } });
                delete bodegasUsadas[c.insumoId];
                alerta(aviso, 'Captura aprobada: consumo ' + s.folio + ' registrado.', 'success');
                cargar();
            }
        });
    }

    function editarCaptura(c) {
        modal({
            titulo: 'Editar captura',
            descripcion: c.descripcion + ' (' + c.empresa + ')',
            campos: [
                { id: 'cantidad', label: 'Cantidad (' + (c.unidad || 'unidad SAP') + ')', requerido: true, numero: true, valor: String(c.cantidad).replace('.', ',') },
                { id: 'np', label: 'NP', digitos: true, valor: c.np || '', max: 10 },
                { id: 'operador', label: 'Operador', requerido: true, valor: c.operador, max: 100 },
                { id: 'observacion', label: 'Observación', tipo: 'textarea', valor: c.observacion || '', max: 300 }
            ],
            alEnviar: async v => {
                await api('capturas/' + c.id, { metodo: 'PUT', cuerpo: { cantidad: v.cantidad, operador: v.operador, observacion: v.observacion, np: v.np || null } });
                alerta(aviso, 'Captura actualizada.', 'success');
                cargar();
            }
        });
    }

    function rechazar(c) {
        modal({
            titulo: 'Rechazar captura',
            descripcion: c.descripcion + ' · ' + num(c.cantidad) + ' ' + (c.unidad || '') + '. No descuenta stock.',
            campos: [{ id: 'motivo', label: 'Motivo', tipo: 'textarea', requerido: true, max: 300 }],
            textoBoton: 'Rechazar', icono: 'bi-x-circle', peligro: true,
            alEnviar: async v => {
                await api('capturas/' + c.id + '/rechazar', { metodo: 'POST', cuerpo: { motivo: v.motivo } });
                alerta(aviso, 'Captura rechazada.', 'success');
                cargar();
            }
        });
    }

    // ---------- Acciones sobre consumos registrados ----------

    async function editarSalida(s) {
        const bodegas = await bodegasDe(s.insumoId);
        modal({
            titulo: 'Editar consumo ' + s.folio,
            descripcion: s.descripcion + ' (' + s.empresa + '). El stock preliminar se recalcula solo.',
            campos: [
                { id: 'bodega', label: 'Bodega SAP', requerido: true, valor: s.bodega, lista: bodegas, max: 8 },
                { id: 'cantidad', label: 'Cantidad (' + (s.unidad || 'unidad SAP') + ')', requerido: true, numero: true, valor: String(s.cantidad).replace('.', ',') },
                { id: 'fecha', label: 'Fecha del consumo', tipo: 'date', requerido: true, valor: Ins.aISO(s.fechaSalida), maxFecha: Ins.hoyISO() },
                { id: 'np', label: 'NP', digitos: true, valor: s.np || '', max: 10 },
                { id: 'operador', label: 'Operador', valor: s.operador || '', max: 100 },
                { id: 'observacion', label: 'Observación', tipo: 'textarea', valor: s.observacion || '', max: 500 }
            ],
            alEnviar: async v => {
                await api('salidas/' + s.id, { metodo: 'PUT', cuerpo: { bodega: v.bodega, cantidad: v.cantidad, fechaSalida: v.fecha, operador: v.operador, observacion: v.observacion, np: v.np || null, versionFila: s.versionFila } });
                alerta(aviso, 'Consumo ' + s.folio + ' actualizado.', 'success');
                cargar();
            }
        });
    }

    function anular(s) {
        modal({
            titulo: 'Anular consumo ' + s.folio,
            descripcion: s.descripcion + ' · ' + num(s.cantidad) + ' ' + (s.unidad || '') + '. Deja de descontar del stock preliminar; queda en el historial.',
            campos: [{ id: 'motivo', label: 'Motivo', tipo: 'textarea', requerido: true, max: 500 }],
            textoBoton: 'Anular', icono: 'bi-slash-circle', peligro: true,
            alEnviar: async v => {
                await api('salidas/' + s.id + '/anular', { metodo: 'POST', cuerpo: { motivo: v.motivo, versionFila: s.versionFila } });
                alerta(aviso, 'Consumo ' + s.folio + ' anulado.', 'success');
                cargar();
            }
        });
    }

    function contabilizar(s) {
        const marcar = !s.contabilizadaSap;
        modal({
            titulo: marcar ? 'Marcar como contabilizado en SAP' : 'Quitar marca «en SAP»',
            descripcion: marcar
                ? 'Indica que este consumo ya fue registrado en SAP. Sigue descontando del preliminar hasta la próxima conciliación.'
                : 'El consumo vuelve a contarse como pendiente de registrar en SAP.',
            campos: marcar ? [{ id: 'referencia', label: 'N° de documento SAP', max: 50 }] : [],
            textoBoton: marcar ? 'Marcar' : 'Quitar marca',
            alEnviar: async v => {
                await api('salidas/' + s.id + '/contabilizada', { metodo: 'POST', cuerpo: { contabilizada: marcar, referenciaSap: v.referencia || null, versionFila: s.versionFila } });
                cargar();
            }
        });
    }

    async function nuevoConsumo() {
        const empresaInicial = document.getElementById('fEmpresa').value || 'FARET';
        const clave = Ins.uuid();
        let lista;
        try {
            lista = await insumosDe(empresaInicial);
        } catch (err) {
            alerta(aviso, err.message);
            return;
        }
        if (!lista.length) {
            alerta(aviso, 'No hay insumos de ' + empresaInicial + ' en el control. Agrégalos en «Control de stock».');
            return;
        }
        const m = modal({
            titulo: 'Registrar consumo',
            descripcion: 'Salida directa (sin captura de planta). Descuenta del stock preliminar al guardar.',
            campos: [
                { id: 'empresa', label: 'Empresa', tipo: 'select', opciones: Ins.empresas, valor: empresaInicial, requerido: true },
                { id: 'insumo', label: 'Insumo', tipo: 'select', opciones: lista.map(i => [String(i.id), i.descripcion + ' · ' + i.itemCode + (i.unidad ? ' (' + i.unidad + ')' : '')]), requerido: true },
                { id: 'bodega', label: 'Bodega SAP', requerido: true, valor: 'Bodega11', max: 8 },
                { id: 'cantidad', label: 'Cantidad', requerido: true, numero: true },
                { id: 'fecha', label: 'Fecha del consumo', tipo: 'date', requerido: true, valor: Ins.hoyISO(), maxFecha: Ins.hoyISO() },
                { id: 'np', label: 'NP', digitos: true, max: 10 },
                { id: 'operador', label: 'Operador', max: 100 },
                { id: 'observacion', label: 'Observación', tipo: 'textarea', max: 500 }
            ],
            alEnviar: async v => {
                const s = await api('salidas', { metodo: 'POST', cuerpo: { claveEnvio: clave, empresa: v.empresa, insumoId: Number(v.insumo), bodega: v.bodega, cantidad: v.cantidad, fechaSalida: v.fecha, operador: v.operador, observacion: v.observacion, np: v.np || null } });
                alerta(aviso, 'Consumo ' + s.folio + ' registrado.', 'success');
                if (tab === 'salidas') cargar();
            }
        });
        m.entradas.empresa.addEventListener('change', async () => {
            const sel = m.entradas.insumo;
            sel.replaceChildren(el('option', { value: '', text: 'Cargando…' }));
            try {
                const otros = await insumosDe(m.entradas.empresa.value);
                sel.replaceChildren(...(otros.length
                    ? otros.map(i => el('option', { value: String(i.id), text: i.descripcion + ' · ' + i.itemCode + (i.unidad ? ' (' + i.unidad + ')' : '') }))
                    : [el('option', { value: '', text: 'Sin insumos en el control' })]));
            } catch (err) {
                Ins.alerta(m.aviso, err.message);
            }
        });
    }

    // ---------- Eventos ----------

    document.querySelectorAll('.admin-tab').forEach(b => b.addEventListener('click', () => {
        document.querySelectorAll('.admin-tab').forEach(x => x.classList.toggle('is-active', x === b));
        tab = b.dataset.tab;
        pagina = 1;
        alerta(aviso, '');
        llenarEstados();
        cargar();
    }));

    document.getElementById('filtrosConsumos').addEventListener('submit', e => {
        e.preventDefault();
        pagina = 1;
        alerta(aviso, '');
        cargar();
    });

    const fNp = document.getElementById('fNp');
    fNp.addEventListener('input', () => {
        const limpio = fNp.value.replace(/\D/g, '').slice(0, 10);
        if (limpio !== fNp.value) fNp.value = limpio;
    });

    const btnNuevo = document.getElementById('btnNuevoConsumo');
    if (btnNuevo) btnNuevo.addEventListener('click', nuevoConsumo);

    document.getElementById('btnEnlaceQr').addEventListener('click', e => {
        const url = e.currentTarget.dataset.url;
        const copiar = el('div', {}, [
            el('p', { text: 'Formulario público para teléfonos (sin login). Genera el código QR a partir de este enlace e imprímelo en planta.' }),
            el('input', { type: 'text', readonly: true, value: url, style: 'width:100%;' }),
            el('div', { class: 'admin-row-actions', style: 'margin-top:12px;' }, [
                Ins.boton('Copiar enlace', 'bi-clipboard', async ev => {
                    try { await navigator.clipboard.writeText(url); ev.currentTarget.lastChild.textContent = ' Copiado'; } catch (x) { /* sin permiso de portapapeles */ }
                }),
                el('a', { class: 'admin-btn admin-btn-secondary', href: url, target: '_blank', rel: 'noopener' }, [Ins.icono('bi-box-arrow-up-right'), ' Abrir formulario'])
            ])
        ]);
        modal({ titulo: 'Enlace del formulario QR', contenido: copiar });
    });

    llenarEstados();
    cargar();
})();
