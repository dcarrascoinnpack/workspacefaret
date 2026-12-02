// Control de Insumos - Control de stock: catalogo, stock inicial/ajustes, stock SAP (apifaret, lectura) y conciliacion manual.
// Depende de insumos-comun.js.
(function () {
    'use strict';
    const { el, num, fechaHora, botonIcono, alerta, filaVacia, modal, api, sap } = Ins;

    const aviso = document.getElementById('alertaStock');
    const tbody = document.getElementById('tbodyStock');
    const sapCache = {};   // "EMPRESA|item" -> respuesta de sap.php?accion=stock (o {error})
    let filas = [];

    const clave = (empresa, item) => empresa + '|' + item;
    const fmtCant = (v, u) => num(v) + (u && v !== null && v !== undefined ? ' ' + u : '');

    function filtros() {
        return {
            empresa: document.getElementById('sEmpresa').value,
            grupo: document.getElementById('sGrupo').value,
            familia: document.getElementById('sFamilia').value,
            texto: document.getElementById('sTexto').value.trim(),
            inactivos: document.getElementById('sInactivos').checked
        };
    }

    // Une el catalogo con el saldo por bodega: un insumo sin stock inicial aparece igual (fila sin bodega).
    async function cargar() {
        filaVacia(tbody, 9, 'Cargando…');
        const f = filtros();
        try {
            const [insumos, stock] = await Promise.all([
                api('insumos', { query: { empresa: f.empresa, incluirInactivos: f.inactivos } }),
                api('stock', { query: { empresa: f.empresa, texto: f.texto } })
            ]);
            llenarFamilias(insumos);

            const porInsumo = {};
            stock.forEach(s => (porInsumo[s.insumoId] = porInsumo[s.insumoId] || []).push(s));
            const t = f.texto.toLowerCase();

            filas = [];
            insumos.forEach(i => {
                if (f.grupo && i.grupoTipo !== f.grupo) return;
                if (f.familia && (i.familia || '') !== f.familia) return;
                if (t && !(i.itemCode.toLowerCase().includes(t) || i.descripcion.toLowerCase().includes(t) || (i.familia || '').toLowerCase().includes(t))) return;
                const saldos = porInsumo[i.id] || [];
                if (!saldos.length) filas.push({ insumo: i, saldo: null });
                saldos.forEach(s => filas.push({ insumo: i, saldo: s }));
            });
            pintar();
        } catch (err) {
            filaVacia(tbody, 9, 'No se pudo cargar.');
            alerta(aviso, err.message);
        }
    }

    function llenarFamilias(insumos) {
        const sel = document.getElementById('sFamilia');
        const actual = sel.value;
        const familias = [...new Set(insumos.map(i => i.familia).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
        sel.replaceChildren(el('option', { value: '', text: 'Todas' }), ...familias.map(x => el('option', { value: x, text: x })));
        sel.value = familias.includes(actual) ? actual : '';
    }

    function sapDeBodega(f) {
        const d = sapCache[clave(f.insumo.empresa, f.insumo.itemCode)];
        if (!d || d.error || !f.saldo) return d && d.error ? { error: d.error } : null;
        const b = d.bodegas.find(x => x.bodega === f.saldo.bodega);
        return { enStock: b ? b.enStock : 0 };
    }

    function pintar() {
        const n = new Set(filas.map(f => f.insumo.id)).size;
        document.getElementById('resumenStock').textContent = n + ' insumo(s) en el control · ' + filas.length + ' fila(s)';
        if (!filas.length) {
            filaVacia(tbody, 9, 'No hay insumos en el control con estos filtros. Usa «Buscar en SAP» para agregarlos.');
            return;
        }
        tbody.replaceChildren(...filas.map(filaStock));
    }

    function filaStock(f) {
        const i = f.insumo;
        const s = f.saldo;
        const u = i.unidad;
        const sapB = sapDeBodega(f);

        let celdaSap = el('td', { style: 'text-align:right;white-space:nowrap;', text: '—' });
        let celdaDif = el('td', { style: 'text-align:right;white-space:nowrap;', text: '—' });
        if (sapB && sapB.error) {
            celdaSap = el('td', { style: 'text-align:right;white-space:nowrap;', class: 'pr-muted', text: 'Error SAP', title: sapB.error });
        } else if (sapB && s) {
            celdaSap.textContent = fmtCant(sapB.enStock, u);
            if (s.stockPreliminar !== null && s.stockPreliminar !== undefined) {
                const dif = sapB.enStock - s.salidasPendientesSap - s.stockPreliminar;
                celdaDif.textContent = num(dif);
                celdaDif.style.color = Math.abs(dif) < 0.0005 ? '' : '#dc2626';
                celdaDif.style.fontWeight = '700';
            }
        }

        const gestion = Ins.puedeGestionar;
        const acciones = el('div', { class: 'admin-row-actions' }, [
            botonIcono('Ver stock SAP por ubicación', 'bi-geo-alt', () => verSap(i, s ? s.bodega : null)),
            gestion && i.activo ? botonIcono(s && s.stockBaseId ? 'Fijar stock inicial en otra bodega' : 'Fijar stock inicial', 'bi-flag', () => fijarInicial(i, s && s.stockBaseId ? '' : (s ? s.bodega : ''))) : null,
            gestion && s && s.stockBaseId ? botonIcono('Ajuste manual', 'bi-plus-slash-minus', () => ajustar(i, s)) : null,
            gestion && s ? botonIcono('Conciliar con SAP', 'bi-arrow-left-right', () => conciliar(i, s)) : null,
            s ? botonIcono('Conciliaciones anteriores', 'bi-journal-check', () => verConciliaciones(i, s)) : null,
            gestion ? botonIcono('Editar familia / activo', 'bi-pencil', () => editarInsumo(i)) : null,
            botonIcono('Historial del insumo', 'bi-clock-history', () => Ins.verHistorial('INSUMO', i.id, i.descripcion))
        ]);

        const inicial = s && s.cantidadBase !== null && s.cantidadBase !== undefined ? s.cantidadBase + s.ajustes : null;
        return el('tr', { class: i.activo ? null : 'admin-row-anulado' }, [
            el('td', { text: i.empresa }),
            el('td', {}, [
                el('strong', { text: i.descripcion }),
                el('div', { class: 'pr-muted', text: i.itemCode + ' · ' + (i.familia || i.grupoNombre || i.grupoTipo) + (i.activo ? '' : ' · inactivo') })
            ]),
            el('td', { text: s ? s.bodega : 'Sin stock inicial' }),
            el('td', { style: 'text-align:right;white-space:nowrap;', text: inicial === null ? '—' : fmtCant(inicial, u), title: s && s.baseDesde ? 'Base desde ' + fechaHora(s.baseDesde) + (s.ajustes ? ' · ajustes ' + num(s.ajustes) : '') : null }),
            el('td', { style: 'text-align:right;white-space:nowrap;', text: s ? fmtCant(s.salidasPorDescontar, u) : '—', title: s && s.salidasPendientesSap ? num(s.salidasPendientesSap) + ' aún no registrado en SAP' : null }),
            el('td', { style: 'text-align:right;white-space:nowrap;font-weight:700;', text: s && s.stockPreliminar !== null && s.stockPreliminar !== undefined ? fmtCant(s.stockPreliminar, u) : '—' }),
            celdaSap,
            celdaDif,
            el('td', {}, [acciones])
        ]);
    }

    async function cargarSap(empresa, item, forzar) {
        const k = clave(empresa, item);
        if (!sapCache[k] || forzar) {
            try {
                sapCache[k] = await sap('stock', { empresa, item });
            } catch (err) {
                sapCache[k] = { error: err.message };
            }
        }
        return sapCache[k];
    }

    async function consultarSapLista() {
        const btn = document.getElementById('btnConsultarSap');
        const pares = [...new Map(filas.map(f => [clave(f.insumo.empresa, f.insumo.itemCode), f.insumo])).values()];
        if (!pares.length) return;
        btn.disabled = true;
        let hechos = 0;
        const cola = pares.slice();
        const trabajador = async () => {
            while (cola.length) {
                const i = cola.shift();
                await cargarSap(i.empresa, i.itemCode, true);
                btn.lastChild.textContent = ' Consultando SAP… ' + (++hechos) + '/' + pares.length;
            }
        };
        await Promise.all([trabajador(), trabajador(), trabajador()]);
        btn.lastChild.textContent = ' Consultar stock SAP de la lista';
        btn.disabled = false;
        pintar();
    }

    function tablaMini(cabecera, filasDatos) {
        return el('table', { class: 'admin-modal-mini-table admin-table' }, [
            el('thead', {}, [el('tr', {}, cabecera.map(c => el('th', { text: c })))]),
            el('tbody', {}, filasDatos.length
                ? filasDatos.map(r => el('tr', {}, r.map((c, n) => el('td', { text: c, style: n > 0 && /^[\d.,\-—\s]+[A-Za-z]*$/.test(c) ? 'text-align:right;' : null }))))
                : [el('tr', {}, [el('td', { colspan: String(cabecera.length), class: 'admin-empty', text: 'Sin stock en SAP.' })])])
        ]);
    }

    async function verSap(i, bodega) {
        const cont = el('div', {}, [el('p', { class: 'pr-muted', text: 'Consultando SAP…' })]);
        modal({ titulo: 'Stock SAP', descripcion: i.descripcion + ' · ' + i.itemCode + ' (' + i.empresa + ')', contenido: cont, ancho: 720 });
        const d = await cargarSap(i.empresa, i.itemCode, true);
        if (d.error) {
            cont.replaceChildren(el('p', { class: 'pr-muted', text: d.error }));
            return;
        }
        cont.replaceChildren(
            el('p', { text: 'Total SAP: ' + fmtCant(d.stockTotal, i.unidad) + ' · consultado ' + fechaHora(d.consultadoEn) }),
            el('h3', { text: 'Por bodega' }),
            tablaMini(['Bodega', 'En stock', 'Comprometido'], d.bodegas.map(b => [b.bodega + (b.bodega === bodega ? ' (esta fila)' : ''), num(b.enStock), num(b.comprometido)])),
            el('h3', { text: 'Por ubicación', style: 'margin-top:16px;' }),
            tablaMini(['Bodega', 'Ubicación', 'Cantidad'], d.ubicaciones.map(b => [b.bodega, b.ubicacion, num(b.cantidad)]))
        );
        pintar();
    }

    async function fijarInicial(i, bodegaSugerida) {
        const d = await cargarSap(i.empresa, i.itemCode, false);
        const bodegasSap = d && !d.error ? d.bodegas.map(b => b.bodega) : [];
        const bodega = bodegaSugerida || bodegasSap[0] || 'Bodega11';
        const enSap = d && !d.error ? (d.bodegas.find(b => b.bodega === bodega) || { enStock: 0 }).enStock : '';
        const claveEnvio = Ins.uuid();
        const m = modal({
            titulo: 'Fijar stock inicial',
            descripcion: i.descripcion + ' (' + i.empresa + '). Punto de partida del stock preliminar en esa bodega.',
            campos: [
                { id: 'bodega', label: 'Bodega SAP', requerido: true, valor: bodega, lista: bodegasSap, max: 8 },
                { id: 'cantidad', label: 'Cantidad (' + (i.unidad || 'unidad SAP') + ')', requerido: true, numero: true, valor: enSap === '' ? '' : String(enSap).replace('.', ','), ayuda: d && !d.error ? 'Propuesto: stock SAP actual de la bodega.' : 'No se pudo leer SAP; ingrésalo a mano.' },
                { id: 'motivo', label: 'Observación', tipo: 'textarea', max: 500 }
            ],
            alEnviar: async v => {
                await api('stock/inicial', { metodo: 'POST', cuerpo: { claveEnvio, empresa: i.empresa, insumoId: i.id, bodega: v.bodega, cantidad: v.cantidad, motivo: v.motivo } });
                alerta(aviso, 'Stock inicial registrado.', 'success');
                cargar();
            }
        });
        if (d && !d.error) {
            m.entradas.bodega.addEventListener('change', () => {
                const b = d.bodegas.find(x => x.bodega === m.entradas.bodega.value.trim());
                m.entradas.cantidad.value = String(b ? b.enStock : 0).replace('.', ',');
            });
        }
    }

    function ajustar(i, s) {
        const claveEnvio = Ins.uuid();
        modal({
            titulo: 'Ajuste manual de stock',
            descripcion: i.descripcion + ' · ' + s.bodega + ' (' + i.empresa + '). Preliminar actual: ' + fmtCant(s.stockPreliminar, i.unidad) + '.',
            campos: [
                { id: 'cantidad', label: 'Ajuste (+ suma, − resta)', requerido: true, numero: true, permitirNegativo: true, ayuda: 'Ejemplo: -5 descuenta 5; 12,5 suma 12,5.' },
                { id: 'motivo', label: 'Motivo', tipo: 'textarea', requerido: true, max: 500 }
            ],
            alEnviar: async v => {
                if (v.cantidad === 0) throw new Error('El ajuste no puede ser cero.');
                await api('stock/ajustes', { metodo: 'POST', cuerpo: { claveEnvio, empresa: i.empresa, insumoId: i.id, bodega: s.bodega, cantidad: v.cantidad, motivo: v.motivo } });
                alerta(aviso, 'Ajuste registrado.', 'success');
                cargar();
            }
        });
    }

    async function conciliar(i, s) {
        const [d, abiertas] = await Promise.all([
            cargarSap(i.empresa, i.itemCode, true),
            api('salidas', { query: { insumoId: i.id, bodega: s.bodega, estado: 'REGISTRADA', soloNoAbsorbidas: true, porPagina: 100 } }).catch(err => ({ error: err.message }))
        ]);
        if (abiertas.error) {
            alerta(aviso, abiertas.error);
            return;
        }
        if (abiertas.total > abiertas.items.length) {
            alerta(aviso, 'Hay más de 100 consumos abiertos en esta bodega: concilia primero los más antiguos o contacta a TI.');
            return;
        }
        const sapBodega = d && !d.error ? ((d.bodegas.find(b => b.bodega === s.bodega) || { enStock: 0 }).enStock) : null;
        const claveEnvio = Ins.uuid();

        const checks = [];
        const resumen = el('p', { style: 'font-weight:700;' });
        const lista = el('div', { class: 'admin-list-box', style: 'max-height:260px;overflow:auto;' },
            abiertas.items.length
                ? abiertas.items.map(x => {
                    const c = el('input', { type: 'checkbox', value: String(x.id) });
                    c.checked = !!x.contabilizadaSap;
                    c.dataset.cantidad = x.cantidad;
                    c.dataset.enSap = x.contabilizadaSap ? '1' : '0';
                    checks.push(c);
                    return el('label', { class: 'admin-filter-checkbox', style: 'display:flex;gap:8px;padding:4px 0;' }, [
                        c, x.folio + ' · ' + Ins.fecha(x.fechaSalida) + ' · ' + fmtCant(x.cantidad, i.unidad) + (x.referenciaSap ? ' · SAP ' + x.referenciaSap : '')
                    ]);
                })
                : [el('p', { class: 'pr-muted', text: 'No hay consumos abiertos en esta bodega.' })]);

        const contenido = el('div', {}, [
            el('p', { text: 'Marca los consumos que YA están descontados en el stock SAP que estás viendo. Los no marcados siguen descontando del preliminar (no se pierden).' }),
            lista,
            resumen
        ]);

        const m = modal({
            titulo: 'Conciliar con SAP',
            descripcion: i.descripcion + ' · ' + s.bodega + ' (' + i.empresa + ')',
            campos: [
                { id: 'stockSap', label: 'Stock SAP de la bodega (' + (i.unidad || 'unidad SAP') + ')', requerido: true, numero: true, valor: sapBodega === null ? '' : String(sapBodega).replace('.', ','), ayuda: d && !d.error ? 'Leído de SAP el ' + fechaHora(d.consultadoEn) : 'No se pudo leer SAP (' + (d && d.error) + '); ingrésalo a mano.' },
                { id: 'adoptar', label: 'Adoptar el stock SAP como nuevo stock base', tipo: 'checkbox', valor: true, ayuda: 'Sin marcar, solo se registra la comparación.' },
                { id: 'observacion', label: 'Observación', tipo: 'textarea', max: 500 }
            ],
            contenido,
            textoBoton: 'Registrar conciliación', icono: 'bi-arrow-left-right', ancho: 680,
            alEnviar: async v => {
                const elegidas = v.adoptar ? checks.filter(c => c.checked).map(c => Number(c.value)) : [];
                const r = await api('conciliaciones', { metodo: 'POST', cuerpo: { claveEnvio, empresa: i.empresa, insumoId: i.id, bodega: s.bodega, stockSap: v.stockSap, adoptar: v.adoptar, salidasContabilizadas: elegidas, observacion: v.observacion } });
                alerta(aviso, 'Conciliación registrada. Diferencia: ' + num(r.diferencia) + (v.adoptar ? '. El stock SAP quedó como nueva base.' : '.'), 'success');
                cargar();
            }
        });

        const recalcular = () => {
            const sapV = Ins.leerNumero(m.entradas.stockSap.value);
            const adoptar = m.entradas.adoptar.checked;
            // Igual que el servidor: al adoptar cuentan los no marcados; si solo se compara, los no marcados "en SAP".
            const pendientes = checks.filter(c => adoptar ? !c.checked : c.dataset.enSap !== '1')
                .reduce((a, c) => a + Number(c.dataset.cantidad), 0);
            checks.forEach(c => { c.disabled = !adoptar; });
            if (isNaN(sapV) || s.stockPreliminar === null || s.stockPreliminar === undefined) {
                resumen.textContent = 'Preliminar actual: ' + fmtCant(s.stockPreliminar, i.unidad);
                return;
            }
            const dif = sapV - pendientes - s.stockPreliminar;
            resumen.textContent = 'Preliminar ' + num(s.stockPreliminar) + ' · pendientes de SAP ' + num(pendientes) + ' · diferencia ' + num(dif)
                + (adoptar ? ' · nuevo preliminar ' + num(sapV - pendientes) : '');
        };
        m.entradas.stockSap.addEventListener('input', recalcular);
        m.entradas.adoptar.addEventListener('change', recalcular);
        checks.forEach(c => c.addEventListener('change', recalcular));
        recalcular();
    }

    async function verConciliaciones(i, s) {
        const cont = el('div', {}, [el('p', { class: 'pr-muted', text: 'Cargando…' })]);
        modal({ titulo: 'Conciliaciones', descripcion: i.descripcion + ' · ' + s.bodega + ' (' + i.empresa + ')', contenido: cont, ancho: 760 });
        try {
            const lista = await api('conciliaciones', { query: { empresa: i.empresa, insumoId: i.id, bodega: s.bodega } });
            cont.replaceChildren(tablaMini(['Fecha', 'Stock SAP', 'Preliminar', 'Pendientes', 'Diferencia', 'Adoptada', 'Usuario'],
                lista.map(c => [fechaHora(c.creadoEn), num(c.stockSap), num(c.stockPreliminar), num(c.salidasPendientes), num(c.diferencia), c.stockBaseNuevaId ? 'Sí' : 'No', c.creadoPor])));
        } catch (err) {
            cont.replaceChildren(el('p', { class: 'pr-muted', text: err.message }));
        }
    }

    function editarInsumo(i) {
        modal({
            titulo: 'Editar insumo',
            descripcion: i.descripcion + ' · ' + i.itemCode + ' (' + i.empresa + '). Un insumo inactivo no aparece en el formulario de planta.',
            campos: [
                { id: 'familia', label: 'Familia', valor: i.familia || '', max: 100, ayuda: 'Ej.: Adhesivos, Tintas, Barnices.' },
                { id: 'activo', label: 'Activo', tipo: 'checkbox', valor: i.activo }
            ],
            alEnviar: async v => {
                await api('insumos/' + i.id, { metodo: 'PUT', cuerpo: { familia: v.familia || null, activo: v.activo } });
                alerta(aviso, 'Insumo actualizado.', 'success');
                cargar();
            }
        });
    }

    // ---------- Buscador SAP ----------

    function buscadorSap() {
        const resultados = el('div', { style: 'margin-top:12px;' });
        const nota = el('p', { class: 'pr-muted' });
        modal({
            titulo: 'Buscar artículos en SAP',
            descripcion: 'Búsqueda de solo lectura por código o descripción, con o sin stock.',
            campos: [
                { id: 'empresa', label: 'Empresa', tipo: 'select', opciones: Ins.empresas, valor: document.getElementById('sEmpresa').value || 'FARET' },
                { id: 'grupo', label: 'Grupo SAP', tipo: 'select', opciones: [['INSUMOS', 'Insumos'], ['SEMIELABORADOS', 'Semielaborados'], ['TERMINADOS', 'Terminados'], ['PAPELES', 'Papeles'], ['', 'Todos']], valor: 'INSUMOS' },
                { id: 'texto', label: 'Código o descripción', requerido: true, max: 60 }
            ],
            contenido: el('div', {}, [nota, resultados]),
            textoBoton: 'Buscar', icono: 'bi-search', ancho: 900,
            alEnviar: async (v, avisoModal) => {
                resultados.replaceChildren(el('p', { class: 'pr-muted', text: 'Buscando…' }));
                const [r, enControl] = await Promise.all([
                    sap('buscar', { empresa: v.empresa, texto: v.texto, grupo: v.grupo }),
                    api('insumos', { query: { empresa: v.empresa, incluirInactivos: true } })
                ]);
                const yaEsta = new Set(enControl.map(x => x.itemCode));
                nota.textContent = r.items.length + ' resultado(s)' + (r.hayMas
                    ? '. SAP tiene ' + r.totalDisponible + ' coincidencias (todos los grupos) y solo se revisan las primeras 100: afina la búsqueda.'
                    : '.');
                resultados.replaceChildren(r.items.length ? el('table', { class: 'admin-table admin-modal-mini-table' }, [
                    el('thead', {}, [el('tr', {}, ['Código', 'Descripción', 'Grupo', 'Unidad', ''].map(t => el('th', { text: t })))]),
                    el('tbody', {}, r.items.map(a => el('tr', {}, [
                        el('td', { text: a.itemCode }),
                        el('td', { text: a.itemName + (a.vigente ? '' : ' (no vigente)') }),
                        el('td', { text: a.grupoNombre || a.grupoTipo }),
                        el('td', { text: a.unidad || '—' }),
                        el('td', {}, [el('div', { class: 'admin-row-actions' }, [
                            botonIcono('Ver stock SAP', 'bi-geo-alt', () => verSap({ empresa: v.empresa, itemCode: a.itemCode, descripcion: a.itemName, unidad: a.unidad }, null)),
                            yaEsta.has(a.itemCode)
                                ? Ins.badge('En control', 'success')
                                : (Ins.puedeGestionar ? botonIcono('Agregar al control', 'bi-plus-circle', ev => agregar(v.empresa, a, ev.currentTarget, avisoModal)) : null)
                        ])])
                    ])))
                ]) : el('p', { class: 'pr-muted', text: 'Sin resultados.' }));
                // El modal generico se cierra cuando alEnviar termina bien: "mantener" lo deja abierto con los resultados.
                throw Object.assign(new Error(''), { mantener: true });
            }
        });
    }

    async function agregar(empresa, a, boton, avisoModal) {
        const familia = sugerirFamilia(a.itemCode, a.itemName);
        boton.disabled = true;
        try {
            await sap('agregar', {}, { empresa, itemCode: a.itemCode, familia });
            boton.replaceWith(Ins.badge('Agregado', 'success'));
            alerta(avisoModal, a.itemName + ' agregado al control' + (familia ? ' (familia ' + familia + ')' : '') + '. Recuerda fijar su stock inicial.', 'success');
            pendienteRecarga = true;
        } catch (err) {
            boton.disabled = false;
            alerta(avisoModal, err.message);
        }
    }

    // Sugerencia editable despues (Editar familia). No es regla: solo orienta el filtro.
    function sugerirFamilia(codigo, nombre) {
        const n = (nombre || '').toUpperCase();
        if (/ADHES|HOT MELT|PEGAMENTO|COLA /.test(n)) return 'Adhesivos';
        if (/^TINTA|PANTONE|\bINK\b/.test(n)) return 'Tintas';
        if (/BARNIZ/.test(n)) return 'Barnices';
        if (/CINTA/.test(n)) return 'Cintas';
        if (/FOLIA/.test(n)) return 'Folias';
        return null;
    }

    let pendienteRecarga = false;
    document.addEventListener('click', e => {
        // Al cerrar el buscador, si se agrego algo, se recarga la tabla.
        if (pendienteRecarga && (e.target.closest('#insModal .admin-modal-header .admin-icon-btn') || e.target.id === 'insModal')) {
            pendienteRecarga = false;
            setTimeout(cargar, 50);
        }
    });

    document.getElementById('filtrosStock').addEventListener('submit', e => { e.preventDefault(); alerta(aviso, ''); cargar(); });
    document.getElementById('sGrupo').addEventListener('change', pintarFiltroLocal);
    document.getElementById('sFamilia').addEventListener('change', pintarFiltroLocal);
    function pintarFiltroLocal() { cargar(); }
    document.getElementById('btnConsultarSap').addEventListener('click', consultarSapLista);
    document.getElementById('btnBuscadorSap').addEventListener('click', buscadorSap);

    cargar();
})();
