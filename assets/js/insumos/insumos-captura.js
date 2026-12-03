// Control de Insumos - formulario publico de captura (sin login). Llama solo a:
//   GET  captura/catalogo.php?accion=buscar       articulos SAP vigentes por codigo o descripcion (sin pliegos ni stock)
//   POST captura/catalogo.php?accion=referencia   referencia local del articulo elegido (la crea con datos de SAP)
//   POST Formularios.Api insumos/publico/capturas crea una captura PENDIENTE (idempotente por claveEnvio)
// Simplificaciones (2026-12-03): NP opcional solo numerica, empresa y operador recordados en una linea,
// ultimos 5 insumos del telefono como botones, observacion plegada y "Registrar otro" que conserva la NP.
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
    const np = $('np');
    const buscar = $('buscarInsumo');
    const insumo = $('insumo');
    const unidad = $('unidad');
    const cantidad = $('cantidad');
    const operador = $('operador');
    const observacion = $('observacion');
    const recientesBox = $('recientes');
    const alerta = $('formAlert');
    const btn = $('btnEnviar');

    let resultados = [];     // opciones del selector: [{codigo, descripcion, unidad}]
    const referencias = {};  // "EMPRESA|codigo" -> insumoId ya resuelto
    let busquedaId = 0;
    let temporizador = null;
    let claveEnvio = null;   // se conserva en reintentos: el servidor no duplica la captura
    const CLAVE_OPERADOR = 'ins-captura-operador';
    const CLAVE_EMPRESA = 'ins-captura-empresa';
    const CLAVE_RECIENTES = 'ins-captura-recientes';
    const MAX_RECIENTES = 5;

    const ver = (elemento, visible) => { elemento.style.display = visible ? '' : 'none'; };

    function leerLocal(clave) {
        try { return localStorage.getItem(clave); } catch (e) { return null; }
    }
    function guardarLocal(clave, valor) {
        try { localStorage.setItem(clave, valor); } catch (e) { /* opcional */ }
    }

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
        recientesBox.querySelectorAll('.ins-chip').forEach(c => {
            const activo = !!i && c.dataset.codigo === i.codigo;
            c.classList.toggle('is-activo', activo);
            c.setAttribute('aria-pressed', activo ? 'true' : 'false');
        });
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

    // ---------- Insumos recientes (por empresa, guardados en este telefono) ----------

    function leerRecientes() {
        try {
            const todos = JSON.parse(leerLocal(CLAVE_RECIENTES) || '{}');
            const lista = Array.isArray(todos[empresa.value]) ? todos[empresa.value] : [];
            return lista.filter(x => x && typeof x.codigo === 'string' && typeof x.descripcion === 'string').slice(0, MAX_RECIENTES);
        } catch (e) {
            return [];
        }
    }

    function guardarReciente(item) {
        let todos;
        try { todos = JSON.parse(leerLocal(CLAVE_RECIENTES) || '{}'); } catch (e) { todos = {}; }
        if (!todos || typeof todos !== 'object' || Array.isArray(todos)) todos = {};
        const previos = Array.isArray(todos[empresa.value]) ? todos[empresa.value] : [];
        todos[empresa.value] = [{ codigo: item.codigo, descripcion: item.descripcion, unidad: item.unidad || '' }]
            .concat(previos.filter(x => x && x.codigo !== item.codigo)).slice(0, MAX_RECIENTES);
        guardarLocal(CLAVE_RECIENTES, JSON.stringify(todos));
    }

    function pintarRecientes() {
        const lista = empresa.value ? leerRecientes() : [];
        recientesBox.replaceChildren(...lista.map(item => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ins-chip';
            b.dataset.codigo = item.codigo;
            b.textContent = item.descripcion;
            b.title = item.descripcion + ' · ' + item.codigo;
            b.setAttribute('aria-pressed', 'false');
            b.addEventListener('click', () => elegirReciente(item));
            return b;
        }));
        ver(recientesBox, lista.length > 0);
        mostrarUnidad();
    }

    function elegirReciente(item) {
        busquedaId++;                 // descarta una busqueda en curso
        clearTimeout(temporizador);
        buscar.value = '';
        resultados = [item];
        claveEnvio = null;
        mostrar('');
        pintarResultados('Selecciona el insumo');
        insumo.value = item.codigo;
        mostrarUnidad();
        cantidad.focus();
    }

    function prepararBuscador() {
        resultados = [];
        buscar.value = '';
        buscar.disabled = !empresa.value;
        buscar.placeholder = empresa.value ? 'Escribe nombre o código (mín. 3 letras)' : 'Elige primero la empresa';
        insumo.replaceChildren(opcion('', '—'));
        insumo.disabled = true;
        unidad.textContent = '';
        pintarRecientes();
    }

    // ---------- Empresa y operador recordados: una linea con "Cambiar" ----------

    function nombreEmpresa() {
        const o = empresa.options[empresa.selectedIndex];
        return o && o.value ? o.textContent : '';
    }

    function modoCompacto(compacto) {
        ver($('recordado'), compacto);
        ver($('campoEmpresa'), !compacto);
        ver($('campoOperador'), !compacto);
        if (compacto) $('recordadoTexto').textContent = nombreEmpresa() + ' · ' + operador.value.trim();
    }

    $('btnCambiar').addEventListener('click', () => {
        modoCompacto(false);
        empresa.focus();
    });

    // ---------- Observacion plegada ----------

    function verObservacion(abierta) {
        ver($('campoObservacion'), abierta);
        ver($('btnObservacion'), !abierta);
    }
    $('btnObservacion').addEventListener('click', () => {
        verObservacion(true);
        observacion.focus();
    });

    // ---------- Busqueda SAP ----------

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

    // ---------- Eventos ----------

    empresa.addEventListener('change', () => {
        mostrar('');
        claveEnvio = null;
        guardarLocal(CLAVE_EMPRESA, empresa.value);
        prepararBuscador();
    });
    // NP: solo digitos (se descarta cualquier otro caracter al escribir o pegar).
    np.addEventListener('input', () => {
        const limpio = np.value.replace(/\D/g, '').slice(0, 10);
        if (limpio !== np.value) np.value = limpio;
        claveEnvio = null;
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
        const valorNp = np.value.trim();
        if (!empresa.value) { modoCompacto(false); return mostrar('Selecciona la empresa.'); }
        if (valorNp && !/^\d{1,10}$/.test(valorNp)) return mostrar('La NP debe tener solo números (hasta 10 dígitos).');
        if (!sel) return mostrar('Selecciona el insumo.');
        if (isNaN(n) || n <= 0) return mostrar('Ingresa una cantidad mayor que cero (hasta 6 decimales).');
        if (operador.value.trim().length < 2) { modoCompacto(false); return mostrar('Ingresa tu nombre.'); }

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
                    np: valorNp || null,
                    web: $('web').value
                })
            });
            if (!resp.ok) throw new Error(await leerError(resp));
            guardarLocal(CLAVE_OPERADOR, operador.value.trim());
            guardarLocal(CLAVE_EMPRESA, empresa.value);
            guardarReciente(sel);
            $('exitoDetalle').textContent = (valorNp ? 'NP ' + valorNp + ' · ' : '') + sel.descripcion + ': '
                + cantidad.value.trim() + (sel.unidad ? ' ' + sel.unidad : '') + '. Queda pendiente de revisión.';
            form.style.display = 'none';
            $('exito').style.display = '';
            claveEnvio = null;
        } catch (err) {
            mostrar(err.message === 'Failed to fetch' ? 'Sin conexión. Inténtalo de nuevo: el envío no se duplicará.' : err.message);
        } finally {
            btn.disabled = false;
        }
    });

    // "Registrar otro": conserva empresa, operador y NP; limpia insumo, cantidad y observacion.
    $('btnOtro').addEventListener('click', () => {
        cantidad.value = '';
        observacion.value = '';
        verObservacion(false);
        $('exito').style.display = 'none';
        form.style.display = '';
        mostrar('');
        prepararBuscador();
        modoCompacto(!!empresa.value && operador.value.trim().length >= 2);
        const primerReciente = recientesBox.querySelector('.ins-chip');
        (primerReciente || buscar).focus();
    });

    // ---------- Inicio ----------
    operador.value = leerLocal(CLAVE_OPERADOR) || '';
    const empresaGuardada = leerLocal(CLAVE_EMPRESA);
    if (empresaGuardada === 'FARET' || empresaGuardada === 'INNPACK') empresa.value = empresaGuardada;
    verObservacion(false);
    prepararBuscador();
    modoCompacto(!!empresa.value && operador.value.trim().length >= 2);
})();
