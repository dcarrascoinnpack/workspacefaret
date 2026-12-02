// Control de Insumos - formulario publico de captura (sin login). Solo usa los endpoints publicos de Formularios.Api:
//   GET  insumos/publico/insumos?empresa=   catalogo activo (id, codigo, descripcion, unidad)
//   POST insumos/publico/capturas           crea una captura PENDIENTE (idempotente por claveEnvio)
(function () {
    'use strict';

    try {
        const tema = localStorage.getItem('workspace-theme');
        if (tema === 'light' || tema === 'dark') document.documentElement.setAttribute('data-theme', tema);
    } catch (e) { /* sin localStorage */ }

    const form = document.getElementById('capturaForm');
    const base = String(form.dataset.api || '').replace(/\/+$/, '') + '/insumos/publico/';
    const $ = id => document.getElementById(id);
    const empresa = $('empresa');
    const buscar = $('buscarInsumo');
    const insumo = $('insumo');
    const unidad = $('unidad');
    const cantidad = $('cantidad');
    const operador = $('operador');
    const observacion = $('observacion');
    const alerta = $('formAlert');
    const btn = $('btnEnviar');

    let catalogo = [];
    let claveEnvio = null;   // se conserva en reintentos: el servidor no duplica la captura
    const CLAVE_OPERADOR = 'ins-captura-operador';
    const CLAVE_EMPRESA = 'ins-captura-empresa';

    function uuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }

    function mostrar(texto, tipo) {
        alerta.textContent = texto || '';
        alerta.className = 'form-alert ' + (tipo || 'error');
        alerta.style.display = texto ? '' : 'none';
        if (texto) alerta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    async function leerError(resp) {
        // Los errores de validacion de la API llegan como text/plain.
        const t = await resp.text().catch(() => '');
        if (resp.status === 429) return t || 'Demasiados envíos seguidos. Espera unos minutos e inténtalo de nuevo.';
        if (!t) return 'No se pudo enviar (error ' + resp.status + ').';
        try { const j = JSON.parse(t); return j.title || j.message || t; } catch (e) { return t.slice(0, 300); }
    }

    function leerNumero(texto) {
        let t = String(texto || '').trim().replace(/\s/g, '');
        if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
        return /^\d+(\.\d{1,6})?$/.test(t) ? Number(t) : NaN;
    }

    function opcion(valor, texto) {
        const o = document.createElement('option');
        o.value = valor;
        o.textContent = texto;
        return o;
    }

    function pintarInsumos() {
        const t = buscar.value.trim().toLowerCase();
        const previo = insumo.value;
        const lista = catalogo.filter(i => !t || i.descripcion.toLowerCase().includes(t) || i.itemCode.toLowerCase().includes(t)
            || (i.familia || '').toLowerCase().includes(t));
        insumo.replaceChildren(opcion('', lista.length ? 'Selecciona el insumo (' + lista.length + ')' : 'Sin coincidencias'),
            ...lista.slice(0, 300).map(i => opcion(String(i.id), i.descripcion + ' · ' + i.itemCode)));
        if (lista.some(i => String(i.id) === previo)) insumo.value = previo;
        else if (lista.length === 1) insumo.value = String(lista[0].id);
        mostrarUnidad();
    }

    function mostrarUnidad() {
        const i = catalogo.find(x => String(x.id) === insumo.value);
        unidad.textContent = i && i.unidad ? '(' + i.unidad + ')' : '';
    }

    async function cargarCatalogo() {
        catalogo = [];
        insumo.disabled = true;
        buscar.disabled = true;
        insumo.replaceChildren(opcion('', empresa.value ? 'Cargando…' : '—'));
        unidad.textContent = '';
        if (!empresa.value) {
            buscar.placeholder = 'Elige primero la empresa';
            return;
        }
        try {
            const resp = await fetch(base + 'insumos?empresa=' + encodeURIComponent(empresa.value), { credentials: 'omit', cache: 'no-store' });
            if (!resp.ok) throw new Error(await leerError(resp));
            catalogo = await resp.json();
            buscar.disabled = false;
            insumo.disabled = false;
            buscar.placeholder = 'Buscar por nombre o código';
            pintarInsumos();
            if (!catalogo.length) mostrar('No hay insumos habilitados para esta empresa. Avisa a tu supervisor.');
        } catch (err) {
            insumo.replaceChildren(opcion('', '—'));
            mostrar(err.message === 'Failed to fetch' ? 'Sin conexión. Revisa la red e inténtalo de nuevo.' : err.message);
        }
    }

    empresa.addEventListener('change', () => {
        mostrar('');
        buscar.value = '';
        claveEnvio = null;
        try { localStorage.setItem(CLAVE_EMPRESA, empresa.value); } catch (e) { /* opcional */ }
        cargarCatalogo();
    });
    buscar.addEventListener('input', pintarInsumos);
    insumo.addEventListener('change', () => { claveEnvio = null; mostrarUnidad(); });
    [cantidad, operador, observacion].forEach(c => c.addEventListener('input', () => { claveEnvio = null; }));

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (btn.disabled) return;
        mostrar('');

        const n = leerNumero(cantidad.value);
        const sel = catalogo.find(x => String(x.id) === insumo.value);
        if (!empresa.value) return mostrar('Selecciona la empresa.');
        if (!sel) return mostrar('Selecciona el insumo.');
        if (isNaN(n) || n <= 0) return mostrar('Ingresa una cantidad mayor que cero (hasta 6 decimales).');
        if (operador.value.trim().length < 2) return mostrar('Ingresa tu nombre.');

        claveEnvio = claveEnvio || uuid();
        btn.disabled = true;
        try {
            const resp = await fetch(base + 'capturas', {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    claveEnvio,
                    empresa: empresa.value,
                    insumoId: sel.id,
                    cantidad: n,
                    operador: operador.value.trim(),
                    observacion: observacion.value.trim() || null,
                    web: $('web').value
                })
            });
            if (!resp.ok) throw new Error(await leerError(resp));
            try { localStorage.setItem(CLAVE_OPERADOR, operador.value.trim()); } catch (x) { /* opcional */ }
            $('exitoDetalle').textContent = sel.descripcion + ': ' + cantidad.value.trim() + (sel.unidad ? ' ' + sel.unidad : '')
                + '. Queda pendiente de revisión.';
            form.style.display = 'none';
            $('exito').style.display = '';
            claveEnvio = null;
        } catch (err) {
            mostrar(err.message === 'Failed to fetch' ? 'Sin conexión. Inténtalo de nuevo: el envío no se duplicará.' : err.message);
        } finally {
            btn.disabled = false;
        }
    });

    $('btnOtro').addEventListener('click', () => {
        cantidad.value = '';
        observacion.value = '';
        $('exito').style.display = 'none';
        form.style.display = '';
        cantidad.focus();
    });

    try {
        operador.value = localStorage.getItem(CLAVE_OPERADOR) || '';
        const e = localStorage.getItem(CLAVE_EMPRESA);
        if (e === 'FARET' || e === 'INNPACK') {
            empresa.value = e;
            cargarCatalogo();
        }
    } catch (x) { /* opcional */ }
})();
