// Etiquetas SAP: busqueda por lote o pre-ingreso, seleccion, vista previa e impresion (PDF con jsPDF).
// Solo lectura: consulta /modules/etiquetas/buscar.php (proxy server-side a apifaret). Depende de etiqueta-lote.js.
(function () {
    'use strict';

    const E = window.EtiquetaLote;
    const VENDOR_PDF = '/assets/vendor/jspdf/jspdf.umd.min.js?v=4.2.1';
    const CLAVE_TAMANO = 'etiquetas-sap-tamano';
    const AVISO_MUCHAS = 300;
    const PREDETERMINADO = 'zebra';   // rollo de la Zebra: 145 x 168 mm

    const $ = id => document.getElementById(id);
    const estado = { modo: 'lote', modoManual: false, etiquetas: [], seleccion: new Set(), foco: null, buscando: false, origen: '' };
    let cargaPdf = null;

    const clave = e => e.preIngreso + '-' + e.linea;

    function el(tag, props, hijos) {
        const n = document.createElement(tag);
        Object.entries(props || {}).forEach(([k, v]) => {
            if (k === 'text') n.textContent = v;
            else if (k === 'class') n.className = v;
            else if (k === 'dataset') Object.assign(n.dataset, v);
            else n.setAttribute(k, v);
        });
        (hijos || []).forEach(h => h && n.appendChild(h));
        return n;
    }

    function alerta(texto, tipo) {
        const a = $('etAlerta');
        a.className = 'admin-alert' + (texto ? ' admin-alert-' + (tipo || 'error') : ' hidden');
        a.textContent = texto || '';
    }

    // ---------- Modo de busqueda ----------
    function ponerModo(modo, manual) {
        estado.modo = modo;
        if (manual !== undefined) estado.modoManual = manual;
        document.querySelectorAll('.et-modo').forEach(b => {
            const activo = b.dataset.modo === modo;
            b.classList.toggle('is-activo', activo);
            b.setAttribute('aria-checked', activo ? 'true' : 'false');
        });
        $('etValor').placeholder = modo === 'lote'
            ? 'Escanea o escribe el lote (ej.: S792010468)'
            : 'Número de pre-ingreso (ej.: 5677)';
        $('etValor').inputMode = modo === 'lote' ? 'text' : 'numeric';
    }

    // Lotes reales: 849 son solo digitos, todos de 14; los pre-ingresos hoy no pasan de 4 o 5 digitos.
    function detectar(valor) {
        return /^\d{1,7}$/.test(valor) ? 'preingreso' : 'lote';
    }

    // ---------- Busqueda ----------
    async function buscar(ev) {
        if (ev) ev.preventDefault();
        if (estado.buscando) return;
        const valor = $('etValor').value.trim();
        if (!valor) { alerta('Escribe un lote o un número de pre-ingreso.', 'warning'); return; }
        if (!estado.modoManual) ponerModo(detectar(valor));
        if (estado.modo === 'preingreso' && !/^[1-9]\d{0,8}$/.test(valor)) { alerta('El número de pre-ingreso debe ser numérico.', 'warning'); return; }
        if (estado.modo === 'lote' && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(valor)) {
            alerta('El lote solo admite letras, números, punto, guion y guion bajo.', 'warning'); return;
        }

        estado.buscando = true;
        $('etBuscar').disabled = true;
        $('etBuscar').innerHTML = '<i class="bi bi-hourglass-split"></i> Buscando…';
        alerta('');
        try {
            const url = '/modules/etiquetas/buscar.php?tipo=' + estado.modo + '&valor=' + encodeURIComponent(valor);
            const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
            let datos = null;
            try { datos = await r.json(); } catch (e) { datos = null; }
            if (!datos) throw new Error(r.redirected || r.status === 401 ? 'Tu sesión expiró. Vuelve a iniciar sesión.' : 'No se pudo leer la respuesta del servidor.');
            if (!r.ok || !datos.ok) throw new Error(datos.mensaje || 'No se pudo consultar SAP.');

            estado.etiquetas = datos.etiquetas || [];
            estado.origen = (estado.modo === 'lote' ? 'Lote ' : 'Pre-ingreso ') + valor;
            if (estado.etiquetas.length === 0) {
                mostrarVacio(estado.modo === 'lote'
                    ? 'No encontramos el lote ' + valor + ' en los pre-ingresos de SAP.'
                    : 'No existe el pre-ingreso ' + valor + ' en SAP o no tiene líneas.');
                return;
            }
            estado.seleccion = new Set(estado.etiquetas.map(clave));
            estado.foco = estado.etiquetas[0];
            if (datos.aviso) alerta(datos.aviso, 'warning');
            pintarLista();
            $('etValor').select();
        } catch (err) {
            mostrarVacio(null);
            alerta(err.message || 'No se pudo consultar SAP.');
        } finally {
            estado.buscando = false;
            $('etBuscar').disabled = false;
            $('etBuscar').innerHTML = '<i class="bi bi-arrow-right-circle"></i> Buscar';
        }
    }

    function mostrarVacio(texto) {
        estado.etiquetas = [];
        estado.seleccion.clear();
        estado.foco = null;
        $('etResultado').hidden = true;
        $('etBarraMovil').hidden = true;
        $('etVacio').hidden = false;
        if (texto) alerta(texto, 'warning');
    }

    // ---------- Lista ----------
    function pintarLista() {
        const lista = $('etLista');
        lista.textContent = '';
        const grupos = new Map();
        estado.etiquetas.forEach(e => {
            if (!grupos.has(e.preIngreso)) grupos.set(e.preIngreso, []);
            grupos.get(e.preIngreso).push(e);
        });

        grupos.forEach((filas, num) => {
            const p = filas[0];
            const marcar = el('input', { type: 'checkbox', 'aria-label': 'Seleccionar todo el pre-ingreso ' + num, dataset: { grupo: String(num) } });
            const cabecera = el('div', { class: 'et-grupo-cabecera' }, [
                el('label', { class: 'et-grupo-check' }, [marcar]),
                el('div', { class: 'et-grupo-info' }, [
                    el('strong', { text: 'Pre-ingreso ' + num }),
                    el('span', { class: 'et-empresa et-empresa-' + String(p.empresa || '').toLowerCase(), text: p.empresa || '—' }),
                    el('span', { class: 'et-grupo-meta', text: [p.ordenCompra ? E.prefijoOc(p.empresa) + '-' + p.ordenCompra : null, p.proveedor, E.fecha(p.fecha)].filter(Boolean).join(' · ') })
                ]),
                el('span', { class: 'et-grupo-total', text: filas.length + (filas.length === 1 ? ' etiqueta' : ' etiquetas') })
            ]);
            const items = el('div', { class: 'et-items' });
            filas.forEach(e => {
                const k = clave(e);
                const check = el('input', { type: 'checkbox', 'aria-label': 'Seleccionar lote ' + e.lote, dataset: { clave: k } });
                check.checked = estado.seleccion.has(k);
                const fila = el('div', { class: 'et-item', dataset: { clave: k }, tabindex: '0', role: 'button', 'aria-label': 'Ver etiqueta del lote ' + e.lote }, [
                    el('label', { class: 'et-item-check' }, [check]),
                    el('div', { class: 'et-item-lote' }, [
                        el('strong', { text: e.lote }),
                        el('small', { text: 'Línea ' + e.linea })
                    ]),
                    el('div', { class: 'et-item-articulo' }, [
                        el('span', { text: e.descripcion || '—' }),
                        el('small', { text: e.articulo })
                    ]),
                    el('div', { class: 'et-item-cantidad' }, [
                        el('strong', { text: E.cantidad(e.cantidad) }),
                        el('small', { text: String(e.unidad || '').toUpperCase() || '—' })
                    ])
                ]);
                items.appendChild(fila);
            });
            lista.appendChild(el('section', { class: 'et-grupo', dataset: { grupo: String(num) } }, [cabecera, items]));
        });

        $('etVacio').hidden = true;
        $('etResultado').hidden = false;
        const n = estado.etiquetas.length;
        $('etResumen').textContent = estado.origen + ' · ' + n + (n === 1 ? ' etiqueta' : ' etiquetas') + (grupos.size > 1 ? ' en ' + grupos.size + ' pre-ingresos' : '');
        actualizarSeleccion();
        pintarFoco();
    }

    function actualizarSeleccion() {
        const total = estado.etiquetas.length;
        const sel = estado.seleccion.size;
        const texto = sel + (sel === 1 ? ' seleccionada' : ' seleccionadas') + ' de ' + total;
        $('etConteo').textContent = texto;
        $('etConteoMovil').textContent = texto;
        const todas = $('etTodas');
        todas.checked = sel > 0 && sel === total;
        todas.indeterminate = sel > 0 && sel < total;
        document.querySelectorAll('#etLista input[data-grupo]').forEach(c => {
            const filas = estado.etiquetas.filter(e => String(e.preIngreso) === c.dataset.grupo);
            const n = filas.filter(e => estado.seleccion.has(clave(e))).length;
            c.checked = n > 0 && n === filas.length;
            c.indeterminate = n > 0 && n < filas.length;
        });
        document.querySelectorAll('#etLista input[data-clave]').forEach(c => {
            c.checked = estado.seleccion.has(c.dataset.clave);
            c.closest('.et-item').classList.toggle('is-seleccionada', c.checked);
        });
        const etiquetaBoton = sel === 0 ? 'Imprimir' : sel === 1 ? 'Imprimir 1 etiqueta' : 'Imprimir ' + sel + ' etiquetas';
        $('etImprimir').querySelector('span').textContent = etiquetaBoton;
        $('etImprimir').disabled = sel === 0;
        $('etDescargar').disabled = sel === 0;
        $('etImprimirMovil').disabled = sel === 0;
        $('etBarraMovil').hidden = total === 0;
    }

    function pintarFoco() {
        document.querySelectorAll('#etLista .et-item').forEach(f => f.classList.toggle('is-foco', !!estado.foco && f.dataset.clave === clave(estado.foco)));
        pintarPreview();
    }

    // ---------- Tamano y vista previa ----------
    // Numero acotado desde un input; vacio o invalido = valor por defecto.
    function numero(id, min, max, defecto) {
        const v = parseFloat(String($(id).value).replace(',', '.'));
        return isFinite(v) ? Math.min(Math.max(v, min), max) : defecto;
    }

    // Tamano elegido + ajustes de impresion (margenes izq./der., desplazamiento y marcas de calibracion).
    function tamanoActual() {
        const id = $('etTamano').value;
        const base = E.TAMANOS[id] || E.TAMANOS[PREDETERMINADO];
        const t = Object.assign({}, base);
        if (id === 'personalizado') {
            t.ancho = numero('etAncho', 30, 300, base.ancho);
            t.alto = numero('etAlto', 30, 400, base.alto);
        }
        const m = margenes(base);
        t.mi = numero('etMi', 0, 40, m.mi);
        t.md = numero('etMd', 0, 40, m.md);
        t.dx = numero('etDx', -30, 30, 0);
        t.marcas = $('etMarcas').checked;
        return t;
    }

    // Margenes predeterminados del tamano (izq./der.).
    function margenes(t) {
        const m = t.margen != null ? t.margen : 2;
        return { mi: t.mi != null ? t.mi : m, md: t.md != null ? t.md : m };
    }

    function guardarTamano() {
        try {
            localStorage.setItem(CLAVE_TAMANO, JSON.stringify({
                id: $('etTamano').value, ancho: $('etAncho').value, alto: $('etAlto').value,
                mi: $('etMi').value, md: $('etMd').value, dx: $('etDx').value, marcas: $('etMarcas').checked
            }));
        } catch (e) { /* sin almacenamiento: se usa el predeterminado */ }
    }

    function cargarTamano() {
        const sel = $('etTamano');
        Object.entries(E.TAMANOS).forEach(([id, t]) => sel.appendChild(el('option', { value: id, text: t.nombre })));
        let g = null;
        try { g = JSON.parse(localStorage.getItem(CLAVE_TAMANO) || 'null'); } catch (e) { g = null; }
        g = g || {};
        sel.value = E.TAMANOS[g.id] ? g.id : PREDETERMINADO;
        $('etAncho').value = g.ancho || E.TAMANOS.personalizado.ancho;
        $('etAlto').value = g.alto || E.TAMANOS.personalizado.alto;
        const m = margenes(E.TAMANOS[sel.value]);
        $('etMi').value = g.mi != null && g.mi !== '' ? g.mi : m.mi;
        $('etMd').value = g.md != null && g.md !== '' ? g.md : m.md;
        $('etDx').value = g.dx != null && g.dx !== '' ? g.dx : 0;
        $('etMarcas').checked = !!g.marcas;
        $('etMedidas').hidden = sel.value !== 'personalizado';
        if (Number($('etDx').value) || Number($('etMi').value) !== m.mi || Number($('etMd').value) !== m.md) $('etAjuste').open = true;
    }

    function restablecerAjuste() {
        const base = E.TAMANOS[$('etTamano').value] || E.TAMANOS[PREDETERMINADO];
        const m = margenes(base);
        $('etMi').value = m.mi; $('etMd').value = m.md; $('etDx').value = 0; $('etMarcas').checked = false;
        guardarTamano();
        pintarPreview();
    }

    // Resume donde queda el contenido y avisa si se saldria de la pagina por algun costado.
    function infoAjuste(t) {
        const l = E.limites(t);
        const f = v => v.toLocaleString('es-CL', { maximumFractionDigits: 1 });
        const info = $('etAjusteInfo');
        const fuera = l.izq < -0.05 ? f(-l.izq) + ' mm por la izquierda' : l.der < -0.05 ? f(-l.der) + ' mm por la derecha' : '';
        info.classList.toggle('is-alerta', !!fuera);
        info.textContent = fuera
            ? 'El contenido se sale ' + fuera + ' de la página: reduce el desplazamiento o aumenta el margen.'
            : 'Contenido desde ' + f(l.izq) + ' mm del borde izquierdo hasta ' + f(l.der) + ' mm del derecho (escala ' + Math.round(l.escala * 100) + ' %).'
              + (t.exacto ? ' En Carta solo se aplica el desplazamiento.' : '');
    }

    function pintarPreview() {
        const canvas = $('etCanvas');
        if (!estado.foco) { $('etPreviewLote').textContent = ''; return; }
        const t = tamanoActual();
        const anchoCss = canvas.parentElement.clientWidth || 320;
        const ratio = window.devicePixelRatio || 1;
        const pxPorPt = Math.min(4, (anchoCss * ratio) / (t.ancho * E.MM));
        try {
            E.dibujarCanvas(canvas, estado.foco, t, pxPorPt);
        } catch (err) {
            alerta(err.message);
        }
        canvas.style.aspectRatio = t.ancho + ' / ' + t.alto;
        infoAjuste(t);
        $('etPreviewLote').textContent = 'Lote ' + estado.foco.lote;
    }

    // ---------- PDF ----------
    function cargarJsPdf() {
        if (window.jspdf && typeof window.jspdf.jsPDF === 'function') return Promise.resolve();
        if (!cargaPdf) {
            cargaPdf = new Promise((ok, mal) => {
                const s = document.createElement('script');
                s.src = VENDOR_PDF;
                s.onload = () => (window.jspdf && typeof window.jspdf.jsPDF === 'function') ? ok() : mal(new Error('No se pudo iniciar el generador de PDF.'));
                s.onerror = () => mal(new Error('No se pudo cargar el generador de PDF.'));
                document.head.appendChild(s);
            }).catch(err => { cargaPdf = null; throw err; });
        }
        return cargaPdf;
    }

    function seleccionadas() {
        return estado.etiquetas.filter(e => estado.seleccion.has(clave(e)));
    }

    function nombreArchivo(lista) {
        const unicos = Array.from(new Set(lista.map(e => e.preIngreso)));
        const base = lista.length === 1 ? 'Etiqueta_' + lista[0].lote : 'Etiquetas_PreIngreso_' + unicos.join('-');
        return base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) + '.pdf';
    }

    async function generar(imprimir) {
        const lista = seleccionadas();
        if (lista.length === 0) return;
        if (lista.length > AVISO_MUCHAS && !window.confirm('Vas a generar ' + lista.length + ' etiquetas. ¿Continuar?')) return;

        // La pestana se abre en el clic (antes de esperar) para que el navegador no la bloquee.
        const ventana = imprimir ? window.open('', '_blank') : null;
        const botones = [$('etImprimir'), $('etDescargar'), $('etImprimirMovil')];
        botones.forEach(b => { b.disabled = true; });
        $('etEstado').textContent = 'Generando ' + lista.length + (lista.length === 1 ? ' etiqueta…' : ' etiquetas…');
        try {
            await cargarJsPdf();
            const { doc, recortes } = E.crearPdf(lista, tamanoActual(), {
                titulo: lista.length === 1 ? 'Etiqueta lote ' + lista[0].lote : 'Etiquetas ' + estado.origen,
                usuario: (window.ETIQUETAS_CONFIG || {}).usuario
            });
            if (imprimir) {
                doc.autoPrint();
                const url = URL.createObjectURL(doc.output('blob'));
                if (ventana) ventana.location.href = url;
                else window.location.href = url;
                setTimeout(() => URL.revokeObjectURL(url), 60000);
                $('etEstado').textContent = 'Listo: elige la impresora Zebra e imprime en «Tamaño real» (100 %), sin «Ajustar».';
            } else {
                doc.save(nombreArchivo(lista));
                $('etEstado').textContent = 'PDF descargado (' + lista.length + (lista.length === 1 ? ' etiqueta).' : ' etiquetas).');
            }
            if (recortes.length) alerta('Texto demasiado largo para este tamaño, se recortó: ' + recortes.slice(0, 3).join(' · '), 'warning');
        } catch (err) {
            if (ventana) ventana.close();
            alerta(err.message || 'No se pudo generar el PDF.');
            $('etEstado').textContent = '';
        } finally {
            actualizarSeleccion();
        }
    }

    // ---------- Eventos ----------
    function iniciar() {
        if (!E) return;
        cargarTamano();
        ponerModo('lote', false);

        $('etForm').addEventListener('submit', buscar);
        $('etValor').addEventListener('input', () => {
            const v = $('etValor').value.trim();
            if (!v) estado.modoManual = false;
            if (!estado.modoManual && v) ponerModo(detectar(v));
        });
        document.querySelectorAll('.et-modo').forEach(b => b.addEventListener('click', () => {
            ponerModo(b.dataset.modo, true);
            $('etValor').focus();
        }));

        $('etTodas').addEventListener('change', ev => {
            estado.seleccion = ev.target.checked ? new Set(estado.etiquetas.map(clave)) : new Set();
            actualizarSeleccion();
        });

        $('etLista').addEventListener('change', ev => {
            const t = ev.target;
            if (t.dataset.grupo) {
                estado.etiquetas.filter(e => String(e.preIngreso) === t.dataset.grupo)
                    .forEach(e => t.checked ? estado.seleccion.add(clave(e)) : estado.seleccion.delete(clave(e)));
            } else if (t.dataset.clave) {
                t.checked ? estado.seleccion.add(t.dataset.clave) : estado.seleccion.delete(t.dataset.clave);
            }
            actualizarSeleccion();
        });

        const enfocar = fila => {
            const e = estado.etiquetas.find(x => clave(x) === fila.dataset.clave);
            if (e) { estado.foco = e; pintarFoco(); }
        };
        $('etLista').addEventListener('click', ev => {
            const fila = ev.target.closest('.et-item');
            if (fila && !ev.target.closest('label')) enfocar(fila);
        });
        $('etLista').addEventListener('keydown', ev => {
            const fila = ev.target.closest('.et-item');
            if (!fila) return;
            if (ev.key === 'Enter') { ev.preventDefault(); enfocar(fila); }
            if (ev.key === ' ') {
                ev.preventDefault();
                const c = fila.querySelector('input[data-clave]');
                c.checked = !c.checked;
                c.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });

        $('etTamano').addEventListener('change', () => {
            $('etMedidas').hidden = $('etTamano').value !== 'personalizado';
            const m = margenes(E.TAMANOS[$('etTamano').value] || E.TAMANOS[PREDETERMINADO]);
            $('etMi').value = m.mi; $('etMd').value = m.md;   // cada tamano parte con sus propios margenes
            guardarTamano();
            pintarPreview();
        });
        ['etAncho', 'etAlto', 'etMi', 'etMd', 'etDx', 'etMarcas'].forEach(id => $(id).addEventListener('change', () => { guardarTamano(); pintarPreview(); }));
        $('etRestablecer').addEventListener('click', restablecerAjuste);

        $('etImprimir').addEventListener('click', () => generar(true));
        $('etImprimirMovil').addEventListener('click', () => generar(true));
        $('etDescargar').addEventListener('click', () => generar(false));

        let espera = null;
        window.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(pintarPreview, 150); });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
