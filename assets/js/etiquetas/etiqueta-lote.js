// Etiquetas SAP: plantilla de la etiqueta de lote (pre-ingreso de lotes de SAP).
// Replica el formato "Etiqueta Lote" de SAP (Crystal, carta vertical): coordenadas en puntos tomadas del PDF original.
// En otros tamanos el diseno se escala de forma uniforme (sin deformar) y se centra dentro del margen imprimible.
// Ningun texto se corta: si no cabe, se reduce la letra o se reparte en mas lineas dentro de su espacio.
// Una sola rutina de dibujo con dos destinos: canvas (vista previa) y jsPDF (impresion), para que se vea igual en ambos.
// El QR contiene SOLO el numero de lote. Depende de /assets/vendor/qrcode-generator/qrcode.js (global qrcode).
(function () {
    'use strict';

    // Diseno en puntos sobre la pagina carta del original (612 x 792). "top" = borde superior del texto.
    const D = {
        caja: { x: 42, y: 28, w: 546, h: 458 },           // zona con contenido (para escalar a otros tamanos)
        // ancho = espacio maximo; lineas/alto = cuantas lineas caben; min = letra minima antes de recortar.
        lote: { cx: 210, top: 33, size: 35.8, bold: true, ancho: 330, min: 14 },
        oc: { x: 46, top: 89.7, size: 19.7, bold: true, ancho: 300, min: 10 },
        proveedor: { x: 46, top: 114.4, size: 17.9, ancho: 300, lineas: 2, alto: 36, min: 8 },
        articulo: { x: 46, top: 152.4, size: 19.7, bold: true, ancho: 300, min: 9 },
        descripcion: { x: 46, top: 180.4, size: 16.1, ancho: 262, lineas: 3, alto: 66, min: 8 },
        cantidad: { cx: 189, top: 245.2, size: 43, bold: true, ancho: 290, min: 16 },
        unidad: { cx: 184, top: 291.3, size: 16.1, ancho: 280, min: 8 },
        datos: { x: 46, tops: [316.7, 340.5, 364.3, 388.1, 411.9], size: 17.9, ancho: 536, min: 8 },   // bajo el QR: ancho completo
        qr: { x: 352.6, y: 81, lado: 230.6, margen: 4 },   // zona de silencio estandar de 4 modulos
        marco: { x: 43.7, y: 448.3, w: 542.2, h: 35.4, grosor: 1 },
        marcoTitulo: { x: 46, top: 453.8, size: 10.5, bold: true, texto: 'Condiciones de almacenamiento:' },
        marcoTexto: { x: 67, top: 467.7, size: 12.2, bold: true, texto: 'Mantener a temperatura ambiente, protegido del sol, lluvia, polvo y humedad.' }
    };
    const ASCENSO = 0.905;            // Arial/Helvetica: linea base = borde superior + 0,905 x tamano
    const MM = 72 / 25.4;
    const SALTO = 1.317;              // interlineado del original (21,2 / 16,1)
    const DPI = 203;                  // resolucion de la Zebra: el QR del PDF se ajusta a puntos enteros

    // Tamanos de pagina (mm). El primero es el predeterminado. "carta" reproduce el PDF de SAP tal cual (sin escalar).
    // margen = mm libres en cada borde (zona imprimible); mi/md = margen izquierdo/derecho propio del tamano.
    // Zebra: 13 mm a la izquierda, elegido en la prueba fisica de calibracion (la impresora pierde el borde izquierdo).
    const TAMANOS = {
        zebra: { nombre: 'Zebra 145 × 168 mm (predeterminado)', ancho: 145, alto: 168, margen: 3, mi: 13, md: 3 },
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

    // Parte en lineas por palabras; null si alguna palabra no cabe sola en el ancho.
    function lineasSinCorte(t, ancho, medir) {
        const lineas = [];
        let actual = '';
        for (const p of t.split(/\s+/).filter(Boolean)) {
            if (medir(p) > ancho) return null;
            const prueba = actual ? actual + ' ' + p : p;
            if (medir(prueba) <= ancho) actual = prueba;
            else { lineas.push(actual); actual = p; }
        }
        if (actual) lineas.push(actual);
        return lineas;
    }

    // Busca la letra mas grande (desde la del diseno hasta cfg.min) con la que el texto cabe completo en sus lineas.
    // Solo si ni con la minima cabe, se recorta (ultimo recurso; con los datos reales de SAP no ocurre).
    function ajustar(t, cfg, medirCon) {
        const max = cfg.lineas || 1;
        for (let size = cfg.size; size >= cfg.min; size = Math.round((size - 0.5) * 10) / 10) {
            const medir = s => medirCon(s, size, !!cfg.bold);
            const lineas = max === 1 ? (medir(t) <= cfg.ancho ? [t] : null) : lineasSinCorte(t, cfg.ancho, medir);
            if (lineas && lineas.length <= max && (max === 1 || (lineas.length - 1) * size * SALTO + size <= cfg.alto)) {
                return { size, lineas, recortado: false };
            }
        }
        const medir = s => medirCon(s, cfg.min, !!cfg.bold);
        return { size: cfg.min, lineas: partir(t, cfg.ancho, max, medir), recortado: true };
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
        const recortes = [];
        // Escribe un campo; las lineas extra se apilan hacia abajo con el interlineado del original.
        const campo = (cfg, texto, top, alineado) => {
            if (!texto) return;
            const a = ajustar(texto, cfg, l.medir);
            if (a.recortado) recortes.push(texto);
            a.lineas.forEach((txt, i) => linea(Object.assign({}, cfg, { top: top + i * a.size * SALTO, size: a.size }), txt, alineado));
        };

        campo(D.lote, t.lote, D.lote.top, 'centro');
        campo(D.oc, t.oc, D.oc.top);
        campo(D.proveedor, t.proveedor, D.proveedor.top);
        campo(D.articulo, t.articulo, D.articulo.top);
        campo(D.descripcion, t.descripcion, D.descripcion.top);
        campo(D.cantidad, t.cantidad, D.cantidad.top, 'centro');
        campo(D.unidad, t.unidad, D.unidad.top, 'centro');
        t.datos.forEach((txt, i) => campo(D.datos, txt, D.datos.tops[i]));

        // QR: modulos negros en tiras horizontales; centrado en su cuadro con zona de silencio.
        // En el PDF el modulo se ajusta a puntos enteros de la impresora (l.modulo), para bordes nitidos.
        if (t.lote) {
            const qr = matrizQr(t.lote);
            const n = qr.getModuleCount();
            const ideal = D.qr.lado / (n + 2 * D.qr.margen);
            const celda = l.modulo ? l.modulo(ideal) : ideal;
            const x0 = l.alinear ? l.alinear(D.qr.x + (D.qr.lado - n * celda) / 2, 'x') : D.qr.x + (D.qr.lado - n * celda) / 2;
            const y0 = l.alinear ? l.alinear(D.qr.y + (D.qr.lado - n * celda) / 2, 'y') : D.qr.y + (D.qr.lado - n * celda) / 2;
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
        return recortes;
    }

    // Escala y posicion del diseno en una pagina de ancho x alto (pt).
    // Ajustes de impresion del tamano (mm): mi/md = margen izquierdo/derecho (independientes), dx = desplazamiento
    // horizontal (+ derecha, - izquierda), marcas = reglas de calibracion. El diseno se escala igual en ambos ejes.
    function colocar(tamano, anchoPt, altoPt) {
        const dx = (Number(tamano.dx) || 0) * MM;
        if (tamano.exacto) return { s: 1, tx: dx, ty: 0 };
        const base = tamano.margen != null ? tamano.margen : 2;
        const mi = (tamano.mi != null ? Number(tamano.mi) : base) * MM;
        const md = (tamano.md != null ? Number(tamano.md) : base) * MM;
        const mv = (tamano.marcas ? Math.max(base, 14) : base) * MM;   // con marcas se reserva arriba/abajo para las reglas
        const util = Math.max(10, anchoPt - mi - md);
        const s = Math.min(util / D.caja.w, (altoPt - 2 * mv) / D.caja.h);
        return { s, tx: mi + (util - D.caja.w * s) / 2 - D.caja.x * s + dx, ty: (altoPt - D.caja.h * s) / 2 - D.caja.y * s };
    }

    // Donde queda el contenido en la pagina (mm), para avisar si se sale por un costado.
    function limites(tamano) {
        const anchoPt = tamano.ancho * MM;
        const p = colocar(tamano, anchoPt, tamano.alto * MM);
        const izq = (p.tx + D.caja.x * p.s) / MM;
        const der = (anchoPt - (p.tx + (D.caja.x + D.caja.w) * p.s)) / MM;
        return { izq, der, escala: p.s };
    }

    // Marcas de calibracion en coordenadas de pagina (pt): borde de la pagina, reglas en mm desde el borde izquierdo
    // (arriba y abajo) y las lineas de margen. La primera cifra que se ve impresa indica cuanto corta la impresora.
    function marcas(m, tamano, anchoPt, altoPt) {
        m.linea(0.3, 0.3, anchoPt - 0.3, 0.3, 0.6); m.linea(anchoPt - 0.3, 0.3, anchoPt - 0.3, altoPt - 0.3, 0.6);
        m.linea(anchoPt - 0.3, altoPt - 0.3, 0.3, altoPt - 0.3, 0.6); m.linea(0.3, altoPt - 0.3, 0.3, 0.3, 0.6);
        const total = Math.floor(tamano.ancho);
        [[0, 1], [altoPt, -1]].forEach(([y0, sentido]) => {
            for (let mm = 0; mm <= total; mm++) {
                const x = mm * MM;
                const largo = (mm % 10 === 0 ? 4 : mm % 5 === 0 ? 2.5 : 1.2) * MM;
                m.linea(x, y0, x, y0 + sentido * largo, mm % 10 === 0 ? 0.6 : 0.35);
                if (mm % 10 === 0 && mm > 0 && mm < total) m.texto(String(mm), x, y0 + sentido * 6.6 * MM, 6.5, 'center');
            }
        });
        const mi = tamano.mi != null ? tamano.mi : tamano.margen || 0;
        const md = tamano.md != null ? tamano.md : tamano.margen || 0;
        const lim = limites(tamano);
        // Trazos cortos donde empieza y termina el contenido de la etiqueta.
        [lim.izq, tamano.ancho - lim.der].forEach(mmX => {
            const x = mmX * MM;
            m.linea(x, 7.5 * MM, x, 9 * MM, 0.6); m.linea(x, altoPt - 7.5 * MM, x, altoPt - 9 * MM, 0.6);
        });
        m.texto('Calibración ' + tamano.ancho + ' × ' + tamano.alto + ' mm · margen izq. ' + mi + ' mm · der. ' + md +
            ' mm · desplazamiento ' + (Number(tamano.dx) || 0) + ' mm · cifras = mm desde el borde izquierdo', anchoPt / 2, altoPt - 11 * MM, 5.5, 'center');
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
        if (tamano.marcas) {
            ctx.setTransform(k, 0, 0, k, 0, 0);
            marcas({
                linea(x1, y1, x2, y2, g) { ctx.lineWidth = g; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
                texto(s, x, y, size, alin) { ctx.font = fuenteCanvas(size, false); ctx.textAlign = alin; ctx.fillText(s, x, y); }
            }, tamano, anchoPt, altoPt);
        }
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
        // Imprimir al 100 %: el dialogo de impresion propone "tamano real" en lugar de "ajustar a la pagina".
        doc.viewerPreferences({ PrintScaling: 'None', PickTrayByPDFSize: true });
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
            rect(x, y, w, h) { doc.rect(X(x), Y(y), w * p.s + 0.05, h * p.s + 0.05, 'F'); },   // solape minimo: sin costuras
            // Modulo del QR = numero entero de puntos de la impresora; origen sobre la grilla de puntos.
            modulo(ideal) { const puntos = Math.max(1, Math.floor(ideal * p.s * DPI / 72)); return puntos * 72 / DPI / p.s; },
            alinear(v, eje) {
                const pt = eje === 'x' ? X(v) : Y(v);
                const ajustado = Math.round(pt * DPI / 72) * 72 / DPI;
                return (ajustado - (eje === 'x' ? p.tx : p.ty)) / p.s;
            },
            marco(x, y, w, h, g) { doc.setLineWidth(g * p.s); doc.rect(X(x), Y(y), w * p.s, h * p.s, 'S'); }
        };
        const recortes = [];
        lista.forEach((e, i) => {
            if (i > 0) doc.addPage([anchoPt, altoPt], anchoPt > altoPt ? 'landscape' : 'portrait');
            dibujar(lienzo, e).forEach(t => recortes.push(e.lote + ': ' + t));
            if (tamano.marcas) {
                marcas({
                    linea(x1, y1, x2, y2, g) { doc.setLineWidth(g); doc.line(x1, y1, x2, y2); },
                    texto(s, x, y, size, alin) { doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.text(textoPdf(s), x, y, { align: alin }); }
                }, tamano, anchoPt, altoPt);
            }
        });
        return { doc, recortes };
    }

    window.EtiquetaLote = { TAMANOS, textos, cantidad, fecha, prefijoOc, dibujarCanvas, crearPdf, limites, MM };
})();
