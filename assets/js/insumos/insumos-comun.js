// Control de Insumos - utilidades compartidas del panel (window.Ins).
// Todo dato de usuario se pinta con textContent (sin innerHTML).
(function () {
    'use strict';

    const API = '/modules/insumos/api.php';
    const SAP = '/modules/insumos/sap.php';

    async function leerError(resp) {
        // Formularios.Api devuelve los errores de validacion como text/plain.
        const texto = await resp.text().catch(() => '');
        if (!texto) return 'Error ' + resp.status + '.';
        try {
            const j = JSON.parse(texto);
            return j.message || j.title || texto;
        } catch (e) {
            return texto.length > 300 ? texto.slice(0, 300) : texto;
        }
    }

    async function pedir(url, opciones) {
        let resp;
        try {
            resp = await fetch(url, opciones);
        } catch (e) {
            throw new Error('Sin conexión con el servidor.');
        }
        if (!resp.ok) {
            const err = new Error(await leerError(resp));
            err.status = resp.status;
            throw err;
        }
        if (resp.status === 204) return null;
        return resp.json();
    }

    function query(params) {
        const q = new URLSearchParams();
        Object.entries(params || {}).forEach(([k, v]) => {
            if (v !== null && v !== undefined && v !== '') q.append(k, String(v));
        });
        const s = q.toString();
        return s ? '&' + s : '';
    }

    // api('salidas', {query:{...}}) | api('salidas', {metodo:'POST', cuerpo:{...}})
    function api(ruta, op) {
        op = op || {};
        const metodo = op.metodo || 'GET';
        const headers = { 'Accept': 'application/json' };
        const init = { method: metodo === 'PUT' ? 'POST' : metodo, headers, credentials: 'same-origin' };
        if (metodo === 'PUT') headers['X-HTTP-Method-Override'] = 'PUT';
        if (op.cuerpo !== undefined) {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(op.cuerpo);
        }
        return pedir(API + '?r=' + encodeURIComponent(ruta) + query(op.query), init);
    }

    function sap(accion, params, cuerpo) {
        const init = { method: cuerpo ? 'POST' : 'GET', headers: { 'Accept': 'application/json' }, credentials: 'same-origin' };
        if (cuerpo) {
            init.headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(cuerpo);
        }
        return pedir(SAP + '?accion=' + encodeURIComponent(accion) + query(params), init);
    }

    function uuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }

    const fmtNum = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 });
    function num(v) {
        return v === null || v === undefined || v === '' || isNaN(Number(v)) ? '—' : fmtNum.format(Number(v));
    }
    function fecha(v) {
        if (!v) return '—';
        const d = new Date(v);
        return isNaN(d) ? '—' : d.toLocaleDateString('es-CL');
    }
    function fechaHora(v) {
        if (!v) return '—';
        const d = new Date(v);
        return isNaN(d) ? '—' : d.toLocaleDateString('es-CL') + ' ' + d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
    }
    function hoyISO() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function aISO(v) {
        if (!v) return '';
        return String(v).slice(0, 10);
    }
    // Acepta "12,5" o "12.5" (y miles con punto si hay coma decimal).
    function leerNumero(texto) {
        let t = String(texto || '').trim().replace(/\s/g, '');
        if (t === '') return NaN;
        if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
        return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
    }

    // el('td', {class:'x', text:'...'}, [hijos])
    function el(tag, attrs, hijos) {
        const n = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([k, v]) => {
            if (v === null || v === undefined || v === false) return;
            if (k === 'text') n.textContent = v;
            else if (k === 'class') n.className = v;
            else if (k === 'onclick') n.addEventListener('click', v);
            else n.setAttribute(k, v === true ? '' : v);
        });
        (hijos || []).forEach(h => { if (h) n.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
        return n;
    }

    function icono(clase) { return el('i', { class: 'bi ' + clase }); }

    function boton(texto, iconoClase, onclick, extra) {
        return el('button', { type: 'button', class: 'admin-btn ' + (extra || 'admin-btn-secondary'), onclick },
            [iconoClase ? icono(iconoClase) : null, ' ' + texto]);
    }

    function botonIcono(titulo, iconoClase, onclick, peligro) {
        return el('button', { type: 'button', class: 'admin-icon-btn' + (peligro ? ' admin-icon-btn-danger' : ''), title: titulo, 'aria-label': titulo, onclick },
            [icono(iconoClase)]);
    }

    function badge(texto, tipo) {
        return el('span', { class: 'badge badge-' + (tipo || 'primary'), text: texto });
    }

    function alerta(contenedor, texto, tipo) {
        if (!contenedor) return;
        contenedor.textContent = texto || '';
        contenedor.className = 'admin-alert ' + (texto ? 'admin-alert-' + (tipo || 'error') : 'hidden');
        if (texto) contenedor.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function filaVacia(tbody, columnas, texto) {
        tbody.replaceChildren(el('tr', {}, [el('td', { colspan: String(columnas), class: 'admin-empty', text: texto })]));
    }

    // ---------- Modal generico ----------
    // modal({titulo, descripcion, campos:[{id,label,tipo,valor,opciones:[[v,t]],requerido,ayuda,lista:[...],paso,min}],
    //        contenido: Node, textoBoton, peligro, alEnviar: async (valores) => {}})
    let overlay;
    function cerrarModal() {
        if (overlay) overlay.classList.add('hidden');
        document.body.style.overflow = '';
    }

    function modal(op) {
        if (!overlay) {
            overlay = el('div', { class: 'admin-modal-overlay hidden', id: 'insModal' });
            overlay.addEventListener('click', e => { if (e.target === overlay) cerrarModal(); });
            document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
            document.body.appendChild(overlay);
        }

        const aviso = el('div', { class: 'admin-alert hidden' });
        const form = el('form', { class: 'admin-change-state', novalidate: true });
        const entradas = {};

        (op.campos || []).forEach(c => {
            const idDom = 'insCampo_' + c.id;
            if (c.tipo === 'checkbox') {
                const chk = el('input', { type: 'checkbox', id: idDom });
                chk.checked = !!c.valor;
                entradas[c.id] = chk;
                form.appendChild(el('label', { class: 'admin-filter-checkbox', for: idDom }, [chk, ' ' + c.label]));
                if (c.ayuda) form.appendChild(el('small', { class: 'pr-muted', text: c.ayuda }));
                return;
            }
            form.appendChild(el('label', { for: idDom, text: c.label + (c.requerido ? ' *' : '') }));
            let input;
            if (c.tipo === 'select') {
                input = el('select', { id: idDom });
                (c.opciones || []).forEach(([v, t]) => input.appendChild(el('option', { value: v, text: t })));
                input.value = c.valor ?? '';
            } else if (c.tipo === 'textarea') {
                input = el('textarea', { id: idDom, rows: '3', maxlength: String(c.max || 500) });
                input.value = c.valor ?? '';
            } else {
                input = el('input', {
                    id: idDom, type: c.tipo || 'text', maxlength: c.tipo === 'date' ? null : String(c.max || 200),
                    inputmode: c.numero ? 'decimal' : (c.digitos ? 'numeric' : null), pattern: c.digitos ? '[0-9]*' : null,
                    autocomplete: 'off', list: c.lista ? idDom + '_lista' : null,
                    max: c.maxFecha || null
                });
                input.value = c.valor ?? '';
                if (c.lista) {
                    const dl = el('datalist', { id: idDom + '_lista' });
                    c.lista.forEach(v => dl.appendChild(el('option', { value: v })));
                    form.appendChild(dl);
                }
            }
            entradas[c.id] = input;
            form.appendChild(input);
            if (c.ayuda) form.appendChild(el('small', { class: 'pr-muted', text: c.ayuda }));
        });

        if (op.contenido) form.appendChild(op.contenido);

        const btn = el('button', { type: 'submit', class: 'admin-btn ' + (op.peligro ? 'admin-btn-secondary' : 'admin-btn-primary') },
            [icono(op.icono || 'bi-check2'), ' ' + (op.textoBoton || 'Guardar')]);
        if (op.alEnviar) form.appendChild(btn);

        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (btn.disabled) return;
            const valores = {};
            for (const c of (op.campos || [])) {
                const i = entradas[c.id];
                valores[c.id] = c.tipo === 'checkbox' ? i.checked : i.value.trim();
                if (c.requerido && valores[c.id] === '') {
                    alerta(aviso, 'Completa «' + c.label + '».');
                    i.focus();
                    return;
                }
                if (c.digitos && valores[c.id] !== '' && !/^\d+$/.test(valores[c.id])) {
                    alerta(aviso, '«' + c.label + '» debe tener solo números.');
                    i.focus();
                    return;
                }
                if (c.numero && valores[c.id] !== '') {
                    const n = leerNumero(valores[c.id]);
                    if (isNaN(n) || (!c.permitirNegativo && n < 0)) {
                        alerta(aviso, '«' + c.label + '» debe ser un número' + (c.permitirNegativo ? '' : ' positivo') + '.');
                        i.focus();
                        return;
                    }
                    valores[c.id] = n;
                }
            }
            btn.disabled = true;
            alerta(aviso, '');
            try {
                await op.alEnviar(valores, aviso);
                cerrarModal();
            } catch (err) {
                if (!err.mantener) alerta(aviso, err.message || 'No se pudo guardar.');
            } finally {
                btn.disabled = false;
            }
        });

        const caja = el('div', { class: 'panel admin-panel admin-modal', style: 'max-width:' + (op.ancho || 560) + 'px;' }, [
            el('div', { class: 'admin-modal-header' }, [
                el('div', { class: 'section-title' }, [el('h2', { text: op.titulo }), op.descripcion ? el('p', { text: op.descripcion }) : null]),
                botonIcono('Cerrar', 'bi-x-lg', cerrarModal)
            ]),
            aviso,
            form
        ]);
        overlay.replaceChildren(caja);
        overlay.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        const primero = form.querySelector('input:not([type=checkbox]),select,textarea');
        if (primero) setTimeout(() => primero.focus(), 30);
        return { aviso, entradas, cerrar: cerrarModal };
    }

    // Historial de una entidad, en el modal.
    async function verHistorial(entidad, id, titulo) {
        const lista = el('div', { class: 'pr-timeline' }, [el('p', { class: 'pr-muted', text: 'Cargando…' })]);
        modal({ titulo: 'Historial', descripcion: titulo, contenido: lista, ancho: 640 });
        try {
            const filas = await api('historial', { query: { entidad, entidadId: id } });
            if (!filas.length) {
                lista.replaceChildren(el('p', { class: 'pr-muted', text: 'Sin movimientos registrados.' }));
                return;
            }
            lista.replaceChildren(...filas.map(h => el('div', { class: 'admin-history-item' }, [
                el('div', { class: 'admin-history-top' }, [
                    el('strong', { text: h.accion }),
                    el('span', { text: fechaHora(h.creadoEn) + ' · ' + (h.usuario || 'formulario público') })
                ]),
                h.detalle ? el('div', { class: 'admin-history-note', text: resumirDetalle(h.detalle) }) : null
            ])));
        } catch (err) {
            lista.replaceChildren(el('p', { class: 'pr-muted', text: err.message }));
        }
    }

    function resumirDetalle(json) {
        try {
            const d = JSON.parse(json);
            const partes = [];
            const plano = (o, pref) => Object.entries(o || {}).forEach(([k, v]) => {
                if (v === null || v === undefined || v === '') return;
                if (typeof v === 'object' && !Array.isArray(v)) plano(v, pref + k + '.');
                else partes.push(pref + k + ': ' + (Array.isArray(v) ? v.join(', ') : v));
            });
            plano(d, '');
            return partes.join(' · ');
        } catch (e) {
            return json;
        }
    }

    function estadoCaptura(c) {
        if (c.estado === 'PENDIENTE') return badge('Pendiente', 'warning');
        if (c.estado === 'APROBADA') return badge('Aprobada' + (c.salidaFolio ? ' · ' + c.salidaFolio : ''), 'success');
        return badge('Rechazada', 'danger');
    }

    function estadoSalida(s) {
        if (s.estado === 'ANULADA') return badge('Anulada', 'danger');
        if (s.absorbidaBaseId) return badge('Conciliada', 'success');
        if (s.contabilizadaSap) return badge('En SAP', 'primary');
        return badge('Pre-consumo', 'warning');
    }

    window.Ins = {
        api, sap, uuid, num, fecha, fechaHora, hoyISO, aISO, leerNumero, el, icono, boton, botonIcono, badge,
        alerta, filaVacia, modal, cerrarModal, verHistorial, estadoCaptura, estadoSalida,
        puedeGestionar: !!(window.INS_CONFIG && window.INS_CONFIG.gestionar),
        empresas: [['FARET', 'Faret'], ['INNPACK', 'Innpack']]
    };
})();
