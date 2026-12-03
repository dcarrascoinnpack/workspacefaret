// Etiquetas SAP: plantilla de la etiqueta de lote (pre-ingreso de lotes de SAP).
// Replica el formato "Etiqueta Lote" de SAP (Crystal, carta vertical): coordenadas en puntos tomadas del PDF original.
// Una sola rutina de dibujo con dos destinos: canvas (vista previa) y jsPDF (impresion), para que se vea igual en ambos.
// El QR contiene SOLO el numero de lote. Depende de /assets/vendor/qrcode-generator/qrcode.js (global qrcode).
(function () {
    'use strict';

    // Diseno en puntos sobre la pagina carta del original (612 x 792). "top" = borde superior del texto.
    const D = {
        caja: { x: 40, y: 26, w: 550, h: 462 },           // zona con contenido (para escalar a otros tamanos)
        lote: { cx: 210, top: 33, size: 35.8, bold: true },
        oc: { x: 46, top: 89.7, size: 19.7, bold: true },
        proveedor: { x: 46, top: 114.4, size: 17.9, ancho: 284 },
        articulo: { x: 46, top: 152.4, size: 19.7, bold: true },
        descripcion: { x: 46, top: 180.4, size: 16.1, ancho: 262, salto: 21.2, lineas: 2 },
        cantidad: { cx: 189, top: 245.2, size: 43, bold: true },
        unidad: { cx: 184, top: 291.3, size: 16.1 },
        datos: { x: 46, tops: [316.7, 340.5, 364.3, 388.1, 411.9], size: 17.9, ancho: 300 },
        qr: { x: 352.6, y: 81, lado: 230.6, margen: 2 },
        marco: { x: 43.7, y: 448.3, w: 542.2, h: 35.4, grosor: 1 },
        marcoTitulo: { x: 46, top: 453.8, size: 10.5, bold: true, texto: 'Condiciones de almacenamiento:' },
        marcoTexto: { x: 67, top: 467.7, size: 12.2, bold: true, texto: 'Mantener a temperatura ambiente, protegido del sol, lluvia, polvo y humedad.' }
    };
    const ASCENSO = 0.905;            // Arial/Helvetica: linea base = borde superior + 0,905 x tamano
    const MM = 72 / 25.4;

    // Tamanos de pagina (mm). "carta" reproduce el PDF de SAP tal cual (sin escalar).
    const TAMANOS = {
        carta: { nombre: 'Carta (igual a SAP)', ancho: 215.9, alto: 279.4, exacto: true },
        '4x6': { nombre: '4 × 6 in vertical (101,6 × 152,4 mm)', ancho: 101.6, alto: 152.4 },
        '6x4': { nombre: '6 × 4 in horizontal (152,4 × 101,6 mm)', ancho: 152.4, alto: 101.6 },
        '4x3': { nombre: '4 × 3 in (101,6 × 76,2 mm)', ancho: 101.6, alto: 76.2 },
        personalizado: { nombre: 'Personalizado…', ancho: 100, alto: 80 }
    };

    function prefijoOc(empresa) {
        const e = String(empresa || '').trim().toUpperCase();
        return e.length >= 2 ? e.slice(0, 2) + '-OC' : 'OC';
    }

    // 1199 -> "1.199,00" (sin depender del agrupamiento de Intl, que en espanol no agrupa 4 digitos).
    function cantidad(valor) {
        const n = Number(valor);
        if (!isFinite(n)) return '';
        const [ent, dec] = Math.abs(n).toFixed(2).split('.');
        return (n < 0 ? '-' : '') + ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
    }

    function fecha(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
        return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
    }

    // Texto de una etiqueta a partir de una linea de la API (un solo lugar para el formato).
    function textos(e) {
        return {
            lote: String(e.lote || ''),
            oc: e.ordenCompra ? prefijoOc(e.empresa) + '-' + e.ordenCompra : '',
            proveedor: e.proveedor || '',
            articulo: e.articulo || '',
            descripcion: e.descripcion || '',
            cantidad: cantidad(e.cantidad),
            unidad: String(e.unidad || '').toUpperCase(),
            datos: [e.categoria, fecha(e.fecha), e.atributo1, e.atributo2, e.atributo3].map(v => v == null ? '' : String(v))
        };
    }

    // Recorta al ancho (como el campo de Crystal: corta sin puntos suspensivos).
    function recortar(t, ancho, medir) {
        if (medir(t) <= ancho) return t;
        let s = t;
        while (s.length > 0 && medir(s) > ancho) s = s.slice(0, -1);
        return s;
    }

    // Parte en lineas por palabras; la ultima linea se recorta si no cabe.
    function partir(t, ancho, max, medir) {
        const palabras = t.split(/\s+/).filter(Boolean);
        const lineas = [];
        let actual = '';
        for (let i = 0; i < palabras.length; i++) {
            const prueba = actual ? actual + ' ' + palabras[i] : palabras[i];
            if (medir(prueba) <= ancho || !actual) {
                actual = prueba;
            } else {
                lineas.push(actual);
                actual = palabras[i];
                if (lineas.length === max - 1) {
                    actual = palabras.slice(i).join(' ');
                    break;
                }
            }
        }
        if (actual) lineas.push(actual);
        return lineas.slice(0, max).map(l => recortar(l, ancho, medir));
    }

    function matrizQr(texto) {
        if (typeof window.qrcode !== 'function') throw new Error('No se cargó el generador de QR.');
        const qr = window.qrcode(0, 'M');
        qr.addData(texto, 'Byte');
        qr.make();
        return qr;
    }

    // Dibuja una etiqueta con un "lienzo" generico (canvas o PDF) en coordenadas del diseno.
    function dibujar(l, e) {
        const t = textos(e);
        const linea = (cfg, texto, alineado) => {
            if (!texto) return;
            const base = cfg.top + cfg.size * ASCENSO;
            if (alineado === 'centro') l.texto(texto, cfg.cx, base, cfg.size, !!cfg.bold, 'center');
            else l.texto(texto, cfg.x, base, cfg.size, !!cfg.bold, 'left');
        };
        const medir = cfg => s => l.medir(s, cfg.size, !!cfg.bold);

        linea(D.lote, t.lote, 'centro');
        linea(D.oc, t.oc);
        linea(D.proveedor, recortar(t.proveedor, D.proveedor.ancho, medir(D.proveedor)));
        linea(D.articulo, t.articulo);
        partir(t.descripcion, D.descripcion.ancho, D.descripcion.lineas, medir(D.descripcion)).forEach((txt, i) =>
            linea({ x: D.descripcion.x, top: D.descripcion.top + i * D.descripcion.salto, size: D.descripcion.size }, txt));
        linea(D.cantidad, t.cantidad, 'centro');
        linea(D.unidad, t.unidad, 'centro');
        t.datos.forEach((txt, i) => linea({ x: D.datos.x, top: D.datos.tops[i], size: D.datos.size },
            recortar(txt, D.datos.ancho, medir(D.datos))));

        // QR: modulos negros en tiras horizontales (menos trazos, nitido en la Zebra).
        if (t.lote) {
            const qr = matrizQr(t.lote);
            const n = qr.getModuleCount();
            const celda = D.qr.lado / (n + 2 * D.qr.margen);
            const x0 = D.qr.x + D.qr.margen * celda;
            const y0 = D.qr.y + D.qr.margen * celda;
            for (let f = 0; f < n; f++) {
                let c = 0;
                while (c < n) {
                    if (!qr.isDark(f, c)) { c++; continue; }
                    const ini = c;
                    while (c < n && qr.isDark(f, c)) c++;
                    l.rect(x0 + ini * celda, y0 + f * celda, (c - ini) * celda, celda);
                }
            }
        }

        l.marco(D.marco.x, D.marco.y, D.marco.w, D.marco.h, D.marco.grosor);
        linea(D.marcoTitulo, D.marcoTitulo.texto);
        linea(D.marcoTexto, D.marcoTexto.texto);
    }

    // Escala y posicion del diseno en una pagina de ancho x alto (pt).
    function colocar(tamano, anchoPt, altoPt) {
        if (tamano && tamano.exacto) return { s: 1, tx: 0, ty: 0 };
        const m = 6;
        const s = Math.min((anchoPt - 2 * m) / D.caja.w, (altoPt - 2 * m) / D.caja.h);
        return { s, tx: (anchoPt - D.caja.w * s) / 2 - D.caja.x * s, ty: (altoPt - D.caja.h * s) / 2 - D.caja.y * s };
    }

    function fuenteCanvas(size, bold) {
        return (bold ? 'bold ' : '') + size + 'px Arial, Helvetica, sans-serif';
    }

    // Vista previa: dibuja la pagina completa en un canvas (blanco = papel).
    function dibujarCanvas(canvas, e, tamano, pxPorPt) {
        const anchoPt = tamano.ancho * MM;
        const altoPt = tamano.alto * MM;
        const k = pxPorPt;
        canvas.width = Math.round(anchoPt * k);
        canvas.height = Math.round(altoPt * k);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const p = colocar(tamano, anchoPt, altoPt);
        ctx.setTransform(k * p.s, 0, 0, k * p.s, k * p.tx, k * p.ty);
        ctx.fillStyle = '#000';
        ctx.strokeStyle = '#000';
        ctx.textBaseline = 'alphabetic';
        dibujar({
            texto(s, x, y, size, bold, alin) { ctx.font = fuenteCanvas(size, bold); ctx.textAlign = alin; ctx.fillText(s, x, y); },
            medir(s, size, bold) { ctx.font = fuenteCanvas(size, bold); return ctx.measureText(s).width; },
            rect(x, y, w, h) { ctx.fillRect(x, y, w + 0.02, h + 0.02); },
            marco(x, y, w, h, g) { ctx.lineWidth = g; ctx.strokeRect(x, y, w, h); }
        }, e);
    }

    // jsPDF solo admite texto WinAnsi con las fuentes estandar: se quitan caracteres fuera de rango.
    function textoPdf(s) {
        return String(s).replace(/[\u{10000}-\u{10FFFF}]/gu, '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
    }

    // PDF: una pagina por etiqueta, en el orden recibido.
    function crearPdf(lista, tamano, meta) {
        const anchoPt = tamano.ancho * MM;
        const altoPt = tamano.alto * MM;
        const doc = new window.jspdf.jsPDF({ unit: 'pt', format: [anchoPt, altoPt], orientation: anchoPt > altoPt ? 'landscape' : 'portrait', compress: true });
        doc.setProperties({ title: textoPdf(meta.titulo || 'Etiquetas'), creator: 'Workspace Faret', author: textoPdf(meta.usuario || 'Workspace Faret') });
        const p = colocar(tamano, anchoPt, altoPt);
        const X = x => p.tx + x * p.s;
        const Y = y => p.ty + y * p.s;
        doc.setTextColor(0, 0, 0);
        doc.setDrawColor(0, 0, 0);
        doc.setFillColor(0, 0, 0);
        const lienzo = {
            texto(s, x, y, size, bold, alin) {
                doc.setFont('helvetica', bold ? 'bold' : 'normal');
                doc.setFontSize(size * p.s);
                doc.text(textoPdf(s), X(x), Y(y), { align: alin, baseline: 'alphabetic' });
            },
            medir(s, size, bold) {
                doc.setFont('helvetica', bold ? 'bold' : 'normal');
                doc.setFontSize(size);
                return doc.getTextWidth(textoPdf(s));
            },
            rect(x, y, w, h) { doc.rect(X(x), Y(y), w * p.s + 0.2, h * p.s + 0.2, 'F'); },   // solape 0,2 pt: sin costuras entre modulos
            marco(x, y, w, h, g) { doc.setLineWidth(g * p.s); doc.rect(X(x), Y(y), w * p.s, h * p.s, 'S'); }
        };
        lista.forEach((e, i) => {
            if (i > 0) doc.addPage([anchoPt, altoPt], anchoPt > altoPt ? 'landscape' : 'portrait');
            dibujar(lienzo, e);
        });
        return doc;
    }

    window.EtiquetaLote = { TAMANOS, textos, cantidad, fecha, prefijoOc, dibujarCanvas, crearPdf, MM };
})();
