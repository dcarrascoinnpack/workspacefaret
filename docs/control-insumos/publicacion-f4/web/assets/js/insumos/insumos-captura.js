// Control de Insumos - formulario publico de captura (sin login). Llama solo a:
//   GET  captura/catalogo.php?accion=buscar       articulos SAP vigentes por codigo o descripcion (sin pliegos ni stock)
//   POST captura/catalogo.php?accion=referencia   referencia local del articulo elegido (la crea con datos de SAP)
//   POST Formularios.Api insumos/publico/capturas crea una captura PENDIENTE (idempotente por claveEnvio)
(function () {
    'use strict';

    try {
        const tema = localStorage.getItem('workspace-theme');
        if (tema === 'light' || tema === 'dark') document.documentElement.setAttribute('data-theme', tema);
    } catch (e) { /* sin localStorage */ }

    const form = document.getElementById('capturaForm');
    const base = String(form.dataset.api || '').replace(/\/+$/, '') + '/insumos/publico/';
    const CATALOGO = '/modules/insumos/captura/catalogo.php';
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

    let resultados = [];     // ultima busqueda: [{codigo, descripcion, unidad}]
    const referencias = {};  // "EMPRESA|codigo" -> insumoId ya resuelto
    let busquedaId = 0;
    let temporizador = null;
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

    function seleccionado() {
        return resultados.find(x => x.codigo === insumo.value) || null;
    }

    function mostrarUnidad() {
        const i = seleccionado();
        unidad.textContent = i && i.unidad ? '(' + i.unidad + ')' : '';
    }

    function pintarResultados(texto) {
        const previo = insumo.value;
        insumo.replaceChildren(opcion('', texto),
            ...resultados.map(i => opcion(i.codigo, i.descripcion + ' · ' + i.codigo)));
        if (resultados.some(i => i.codigo === previo)) insumo.value = previo;
        else if (resultados.length === 1) insumo.value = resultados[0].codigo;
        insumo.disabled = !resultados.length;
        mostrarUnidad();
    }

    function prepararBuscador() {
        resultados = [];
        buscar.value = '';
        buscar.disabled = !empresa.value;
        buscar.placeholder = empresa.value ? 'Escribe nombre o código (mín. 3 letras)' : 'Elige primero la empresa';
        insumo.replaceChildren(opcion('', '—'));
        insumo.disabled = true;
        unidad.textContent = '';
    }

    async function buscarEnSap() {
        const texto = buscar.value.trim();
        const id = ++busquedaId;
        if (texto.length < 3) {
            resultados = [];
            pintarResultados(texto ? 'Escribe al menos 3 letras' : '—');
            return;
        }
        insumo.replaceChildren(opcion('', 'Buscando…'));
        insumo.disabled = true;
        try {
            const resp = await fetch(CATALOGO + '?accion=buscar&empresa=' + encodeURIComponent(empresa.value)
                + '&texto=' + encodeURIComponent(texto), { credentials: 'omit', cache: 'no-store' });
            if (!resp.ok) throw new Error(await leerError(resp));
            const datos = await resp.json();
            if (id !== busquedaId) return;   // llego tarde: ya hay otra busqueda en curso
            resultados = datos.items || [];
            mostrar('');
            pintarResultados(resultados.length
                ? 'Selecciona el insumo (' + resultados.length + (datos.hayMas ? '+: afina la búsqueda' : '') + ')'
                : 'Sin coincidencias en SAP');
        } catch (err) {
            if (id !== busquedaId) return;
            resultados = [];
            pintarResultados('—');
            mostrar(err.message === 'Failed to fetch' ? 'Sin conexión. Revisa la red e inténtalo de nuevo.' : err.message);
        }
    }

    async function resolverInsumo(sel) {
        const k = empresa.value + '|' + sel.codigo;
        if (referencias[k]) return referencias[k];
        const resp = await fetch(CATALOGO + '?accion=referencia', {
            method: 'POST',
            credentials: 'omit',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ empresa: empresa.value, codigo: sel.codigo })
        });
        if (!resp.ok) throw new Error(await leerError(resp));
        const r = await resp.json();
        if (!r.insumoId) throw new Error('No se pudo preparar el registro. Inténtalo de nuevo.');
        referencias[k] = r.insumoId;
        return r.insumoId;
    }

    empresa.addEventListener('change', () => {
        mostrar('');
        claveEnvio = null;
        try { localStorage.setItem(CLAVE_EMPRESA, empresa.value); } catch (e) { /* opcional */ }
        prepararBuscador();
    });
    buscar.addEventListener('input', () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(buscarEnSap, 400);   // una consulta cuando el operador deja de escribir
    });
    insumo.addEventListener('change', () => { claveEnvio = null; mostrarUnidad(); });
    [cantidad, operador, observacion].forEach(c => c.addEventListener('input', () => { claveEnvio = null; }));

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (btn.disabled) return;
        mostrar('');

        const n = leerNumero(cantidad.value);
        const sel = seleccionado();
        if (!empresa.value) return mostrar('Selecciona la empresa.');
        if (!sel) return mostrar('Selecciona el insumo.');
        if (isNaN(n) || n <= 0) return mostrar('Ingresa una cantidad mayor que cero (hasta 6 decimales).');
        if (operador.value.trim().length < 2) return mostrar('Ingresa tu nombre.');

        claveEnvio = claveEnvio || uuid();
        btn.disabled = true;
        try {
            const insumoId = await resolverInsumo(sel);
            const resp = await fetch(base + 'capturas', {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    claveEnvio,
                    empresa: empresa.value,
                    insumoId,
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
        }
    } catch (x) { /* opcional */ }
    prepararBuscador();
})();
