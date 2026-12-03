// Control de Insumos - exportacion de informes a Excel (.xlsx propio, sin librerias) y PDF (jsPDF + autotable,
// copiados en /assets/vendor/jspdf y cargados solo al pedir un PDF). Formato corporativo de faret-mantenimiento.
// SOLO LECTURA: usa las mismas rutas GET que la pantalla (api.php / sap.php), con la sesion y permisos del usuario.
// Con filtros exporta lo filtrado; sin filtros, todo. Ignora la paginacion de la pantalla. Depende de insumos-comun.js.
(function () {
    'use strict';
    const Ins = window.Ins;
    const $ = id => document.getElementById(id);

    const MARCA = { nombre: 'Workspace Faret', subtitulo: 'Control de Insumos' };
    const LOGO = '/assets/img/logo-faret.png';
    const VENDOR = '/assets/vendor/jspdf/';
    const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const POR_PAGINA = 100;      // maximo que acepta Formularios.Api
    const MAX_PAGINAS = 100;     // tope de 10.000 registros por informe
    const MAX_PAGINAS_SAP = 40;  // mismo tope que sap.php (800 articulos por grupo)

    // ===================================================================== formato

    const fmtNum = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 });
    const dos = n => String(n).padStart(2, '0');

    function aFecha(v) {
        if (v instanceof Date) return isNaN(v) ? null : v;
        if (!v) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
        const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
        return isNaN(d) ? null : d;
    }
    function fmtFecha(d) { return dos(d.getDate()) + '-' + dos(d.getMonth() + 1) + '-' + d.getFullYear(); }
    function fmtFechaHora(d) { return fmtFecha(d) + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes()); }
    function aNumero(v) {
        if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
        const n = Number(v);
        return isFinite(n) ? n : null;
    }
    function textoDe(v, tipo) {
        if (v === null || v === undefined || v === '') return '';
        if (tipo === 'numero') { const n = aNumero(v); return n === null ? String(v) : fmtNum.format(n); }
        if (tipo === 'fecha' || tipo === 'fechaHora') {
            const d = aFecha(v);
            return d ? (tipo === 'fecha' ? fmtFecha(d) : fmtFechaHora(d)) : '';
        }
        return String(v);
    }

    // ===================================================================== XLSX (Office Open XML minimo)
    // Texto como inlineStr: Excel nunca lo evalua como formula aunque empiece por = + - @ (sin inyeccion de formulas).

    function xml(s) {
        return String(s)
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function letra(i) {
        let n = i + 1, s = '';
        while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
        return s;
    }

    // Indices de cellXfs (mismo orden que ESTILOS).
    const S = { normal: 0, titulo: 1, meta: 2, head: 3, texto: 4, entero: 5, decimal: 6, fecha: 7, fechaHora: 8,
        totEt: 9, totEnt: 10, totDec: 11, seccion: 12, aviso: 13 };
    const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + '<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.###"/><numFmt numFmtId="165" formatCode="dd-mm-yyyy"/>'
        + '<numFmt numFmtId="166" formatCode="dd-mm-yyyy hh:mm"/></numFmts>'
        + '<fonts count="8">'
        + '<font><sz val="10"/><name val="Calibri"/></font>'
        + '<font><b/><sz val="15"/><color rgb="FF17386A"/><name val="Calibri"/></font>'
        + '<font><sz val="9"/><color rgb="FF5A6880"/><name val="Calibri"/></font>'
        + '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
        + '<font><sz val="10"/><color rgb="FF1B2A41"/><name val="Calibri"/></font>'
        + '<font><b/><sz val="10"/><color rgb="FF1B2A41"/><name val="Calibri"/></font>'
        + '<font><b/><sz val="11"/><color rgb="FF17386A"/><name val="Calibri"/></font>'
        + '<font><sz val="9"/><color rgb="FF8F5A04"/><name val="Calibri"/></font>'
        + '</fonts>'
        + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
        + '<fill><patternFill patternType="solid"><fgColor rgb="FF17386A"/><bgColor indexed="64"/></patternFill></fill>'
        + '<fill><patternFill patternType="solid"><fgColor rgb="FFE3EDFD"/><bgColor indexed="64"/></patternFill></fill></fills>'
        + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
        + '<border><left style="thin"><color rgb="FFE2E8F1"/></left><right style="thin"><color rgb="FFE2E8F1"/></right>'
        + '<top style="thin"><color rgb="FFE2E8F1"/></top><bottom style="thin"><color rgb="FFE2E8F1"/></bottom><diagonal/></border></borders>'
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + '<cellXfs count="14">'
        + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
        + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
        + '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
        + '<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="3" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="165" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
        + '<xf numFmtId="166" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
        + '<xf numFmtId="3" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
        + '<xf numFmtId="164" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
        + '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
        + '<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
        + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

    function serialExcel(d) {
        return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) / 86400000 + 25569;
    }

    // Valor -> [valor para la celda, estilo] segun el tipo de la columna.
    function celdaTipada(v, tipo, total) {
        if (tipo === 'numero') {
            const n = aNumero(v);
            if (n === null) return ['', total ? S.totEt : S.texto];
            return [n, Number.isInteger(n) ? (total ? S.totEnt : S.entero) : (total ? S.totDec : S.decimal)];
        }
        if (tipo === 'fecha' || tipo === 'fechaHora') {
            const d = aFecha(v);
            return d ? [serialExcel(d), tipo === 'fecha' ? S.fecha : S.fechaHora] : ['', S.texto];
        }
        return [v === null || v === undefined ? '' : String(v), total ? S.totEt : S.texto];
    }

    function celdaXml(ref, v, s) {
        if (v === null || v === undefined || v === '') return '<c r="' + ref + '" s="' + s + '"/>';
        if (typeof v === 'number') return '<c r="' + ref + '" s="' + s + '"><v>' + v + '</v></c>';
        return '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xml(String(v).slice(0, 32767)) + '</t></is></c>';
    }

    // Hoja a partir de filas [{celdas:[[valor, estilo]...]}]; anchos por contenido; filtro y panel congelado opcionales.
    function hojaXml(filas, op) {
        const anchos = [];
        let cuerpo = '';
        filas.forEach((f, r) => {
            cuerpo += '<row r="' + (r + 1) + '">';
            f.forEach((c, i) => {
                if (!c) return;
                const [v, s] = c;
                cuerpo += celdaXml(letra(i) + (r + 1), v, s);
                if (s !== S.titulo && s !== S.meta && s !== S.seccion && s !== S.aviso) {
                    const largo = s === S.fecha ? 10 : s === S.fechaHora ? 16 : typeof v === 'number' ? fmtNum.format(v).length + 1 : String(v).length;
                    anchos[i] = Math.max(anchos[i] || 8, Math.min(60, largo + 2));
                }
            });
            cuerpo += '</row>';
        });
        let s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            + '<sheetViews><sheetView workbookViewId="0"' + (op.activa ? ' tabSelected="1"' : '') + ' showGridLines="0">'
            + (op.congelar ? '<pane ySplit="' + op.congelar + '" topLeftCell="A' + (op.congelar + 1) + '" activePane="bottomLeft" state="frozen"/>' : '')
            + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
        if (anchos.length) {
            s += '<cols>';
            for (let i = 0; i < anchos.length; i++) s += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (anchos[i] || 10) + '" customWidth="1"/>';
            s += '</cols>';
        }
        s += '<sheetData>' + cuerpo + '</sheetData>';
        if (op.filtro) s += '<autoFilter ref="' + op.filtro + '"/>';
        s += '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
            + '<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>';
        return s;
    }

    function generarXlsx(inf, ctx) {
        const columnas = inf.columnas;
        const meta = 'Emitido: ' + fmtFechaHora(ctx.generado) + (ctx.usuario ? ' · ' + ctx.usuario : '') + ' · ' + MARCA.nombre;
        const filtrosTxt = inf.filtros.length ? 'Filtros: ' + inf.filtros.map(f => f.etiqueta + ': ' + f.valor).join(' · ')
            : 'Sin filtros: todos los registros a los que tiene acceso.';

        // Hoja 1: datos
        const h1 = [
            [[inf.titulo, S.titulo]],
            [[meta, S.meta]],
            [[filtrosTxt, S.meta]],
            [['Registros: ' + inf.filas.length.toLocaleString('es-CL'), S.meta]]
        ];
        if (inf.aviso) h1.push([['Aviso: ' + inf.aviso, S.aviso]]);
        h1.push([]);
        const filaEncabezado = h1.length; // indice 0-based
        h1.push(columnas.map(c => [c.titulo, S.head]));
        inf.filas.forEach(f => h1.push(columnas.map(c => celdaTipada(c.valor(f), c.tipo, false))));
        const ultima = h1.length;
        if (!inf.filas.length) h1.push([['No hay registros que coincidan con los filtros aplicados.', S.meta]]);
        const filtro = inf.filas.length ? 'A' + (filaEncabezado + 1) + ':' + letra(columnas.length - 1) + ultima : null;

        // Hoja 2: resumen (indicadores + tablas de resumen + notas)
        const h2 = [[[inf.titulo + ' · Resumen', S.titulo]], [[meta, S.meta]], [[filtrosTxt, S.meta]], []];
        if (inf.indicadores.length) {
            h2.push([['Indicadores', S.seccion]]);
            h2.push([['Indicador', S.head], ['Valor', S.head]]);
            inf.indicadores.forEach(k => h2.push([[k.etiqueta, S.texto], celdaTipada(k.numero ?? k.valor, k.numero !== undefined ? 'numero' : 'texto', false)]));
            h2.push([]);
        }
        (inf.resumenes || []).forEach(r => {
            h2.push([[r.titulo, S.seccion]]);
            h2.push(r.columnas.map(c => [c.titulo, S.head]));
            if (!r.filas.length) h2.push([['Sin registros.', S.meta]]);
            r.filas.forEach(f => h2.push(f.map((v, i) => celdaTipada(v, r.columnas[i].tipo, false))));
            if (r.total && r.filas.length) h2.push(r.total.map((v, i) => celdaTipada(v, r.columnas[i].tipo, true)));
            h2.push([]);
        });
        (inf.notas || []).forEach(n => h2.push([[n, S.meta]]));

        const enc = new TextEncoder();
        const nombreFiltro = "'Datos'!$A$" + (filaEncabezado + 1) + ':$' + letra(columnas.length - 1) + '$' + ultima;
        const archivos = [
            ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
                + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                + '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
            ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
            ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                + '<sheets><sheet name="Datos" sheetId="1" r:id="rId1"/><sheet name="Resumen" sheetId="2" r:id="rId2"/></sheets>'
                + (filtro ? '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">' + xml(nombreFiltro) + '</definedName></definedNames>' : '')
                + '</workbook>'],
            ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
                + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
                + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
            ['xl/styles.xml', ESTILOS],
            ['xl/worksheets/sheet1.xml', hojaXml(h1, { activa: true, congelar: filaEncabezado + 1, filtro })],
            ['xl/worksheets/sheet2.xml', hojaXml(h2, {})]
        ];
        return new Blob([zipSinComprimir(archivos.map(([nombre, txt]) => ({ nombre, datos: enc.encode(txt) })))], { type: XLSX_MIME });
    }

    // ZIP "stored" (sin compresion): suficiente para un .xlsx valido y sin dependencias.
    const TABLA_CRC = (function () {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
            t[n] = c >>> 0;
        }
        return t;
    })();
    function crc32(b) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }
    function zipSinComprimir(archivos) {
        const enc = new TextEncoder();
        const d = new Date();
        const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
        const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
        const locales = [], central = [];
        let offset = 0;
        archivos.forEach(a => {
            const n = enc.encode(a.nombre);
            const crc = crc32(a.datos);
            const L = new DataView(new ArrayBuffer(30));
            L.setUint32(0, 0x04034b50, true); L.setUint16(4, 20, true); L.setUint16(6, 0x0800, true); L.setUint16(8, 0, true);
            L.setUint16(10, hora, true); L.setUint16(12, dia, true); L.setUint32(14, crc, true);
            L.setUint32(18, a.datos.length, true); L.setUint32(22, a.datos.length, true); L.setUint16(26, n.length, true); L.setUint16(28, 0, true);
            locales.push(new Uint8Array(L.buffer), n, a.datos);
            const C = new DataView(new ArrayBuffer(46));
            C.setUint32(0, 0x02014b50, true); C.setUint16(4, 20, true); C.setUint16(6, 20, true); C.setUint16(8, 0x0800, true);
            C.setUint16(10, 0, true); C.setUint16(12, hora, true); C.setUint16(14, dia, true); C.setUint32(16, crc, true);
            C.setUint32(20, a.datos.length, true); C.setUint32(24, a.datos.length, true); C.setUint16(28, n.length, true);
            C.setUint32(42, offset, true);
            central.push(new Uint8Array(C.buffer), n);
            offset += 30 + n.length + a.datos.length;
        });
        const tam = central.reduce((s, p) => s + p.length, 0);
        const E = new DataView(new ArrayBuffer(22));
        E.setUint32(0, 0x06054b50, true); E.setUint16(8, archivos.length, true); E.setUint16(10, archivos.length, true);
        E.setUint32(12, tam, true); E.setUint32(16, offset, true);
        return new Blob([...locales, ...central, new Uint8Array(E.buffer)]);
    }

    // ===================================================================== PDF (jsPDF + autotable)

    let cargaPdf = null;
    function cargarScript(src) {
        return new Promise((ok, mal) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = ok;
            s.onerror = () => mal(new Error('No se pudo cargar el generador de PDF.'));
            document.head.appendChild(s);
        });
    }
    function cargarJsPdf() {
        if (!cargaPdf) {
            cargaPdf = cargarScript(VENDOR + 'jspdf.umd.min.js?v=4.2.1')
                .then(() => cargarScript(VENDOR + 'jspdf.plugin.autotable.min.js?v=5.0.9'))
                .then(() => {
                    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function' || typeof window.autoTable !== 'function') {
                        throw new Error('No se pudo iniciar el generador de PDF.');
                    }
                })
                .catch(e => { cargaPdf = null; throw e; });
        }
        return cargaPdf;
    }

    let logoBytes;
    async function cargarLogo() {
        if (logoBytes !== undefined) return logoBytes;
        try {
            const r = await fetch(LOGO, { credentials: 'same-origin' });
            logoBytes = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
        } catch (e) {
            logoBytes = null;
        }
        return logoBytes;
    }

    const COL = {
        marca: [23, 56, 106], acento: [37, 99, 214], tinta: [27, 42, 65], tenue: [90, 104, 128],
        linea: [226, 232, 241], alterna: [244, 247, 252], suave: [227, 237, 253]
    };
    const TONOS = {
        ok: { texto: [23, 121, 76], fondo: [230, 244, 237] },
        warn: { texto: [143, 90, 4], fondo: [251, 240, 220] },
        danger: { texto: [180, 45, 45], fondo: [253, 236, 236] },
        info: { texto: [23, 56, 106], fondo: [227, 237, 253] },
        neutral: { texto: [90, 104, 128], fondo: [238, 241, 246] }
    };
    const MARGEN = 14, TOPE = 33, PIE = 18;

    // Las fuentes estandar del PDF usan WinAnsi: tildes, ñ y ° salen bien; lo demas se aproxima sin romper el texto.
    function textoPdf(v) {
        return String(v)
            .replace(/[‘’‚′]/g, "'")
            .replace(/[“”„″«»]/g, '"')
            .replace(/[–—−]/g, '-')
            .replace(/…/g, '...')
            .replace(/[•●]/g, '·')
            .replace(/[   ]/g, ' ')
            .replace(/\r\n?/g, '\n')
            .replace(/\t/g, '  ')
            .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '')
            .normalize('NFC')
            .replace(/[\u{10000}-\u{10FFFF}]/gu, '')   // emojis y otros fuera del plano basico: se omiten
            .replace(/[✓✔]/g, 'v')
            .replace(/[^\n -ÿ]/g, '?')
            .replace(/ {2,}/g, ' ');
    }
    const txt = (v, tipo) => textoPdf(textoDe(v, tipo));
    const finalY = doc => (doc.lastAutoTable && doc.lastAutoTable.finalY) || TOPE;

    function asegurarEspacio(l, y, necesario) {
        if (y + necesario <= l.alto - PIE) return y;
        l.doc.addPage();
        return TOPE + 4;
    }

    // Encabezado y pie de TODAS las paginas (al final, para conocer el total de paginas).
    function marcos(l, ctx, logo) {
        const { doc, ancho, alto } = l;
        const total = doc.getNumberOfPages();
        for (let p = 1; p <= total; p++) {
            doc.setPage(p);
            let x = MARGEN;
            if (logo) {
                try {
                    doc.addImage(logo, 'PNG', MARGEN, 8, 17, 17, 'logo-faret', 'FAST');
                    x = MARGEN + 20;
                } catch (e) { /* sin logo legible: solo texto */ }
            }
            doc.setFont('helvetica', 'bold').setFontSize(11.5).setTextColor(...COL.marca);
            doc.text(MARCA.nombre, x, 15);
            doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...COL.tenue);
            doc.text(textoPdf(MARCA.subtitulo), x, 20);
            const derecha = ancho - MARGEN;
            if (ctx.empresa) {
                doc.setFont('helvetica', 'bold').setFontSize(8);
                const w = doc.getTextWidth(textoPdf(ctx.empresa)) + 6;
                doc.setFillColor(...COL.marca).roundedRect(derecha - w, 9.5, w, 6, 1.2, 1.2, 'F');
                doc.setTextColor(255, 255, 255).text(textoPdf(ctx.empresa), derecha - w / 2, 13.6, { align: 'center' });
            }
            doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...COL.tenue);
            doc.text(textoPdf('Emitido: ' + fmtFechaHora(ctx.generado) + (ctx.usuario ? ' · ' + ctx.usuario : '')), derecha, 21, { align: 'right' });
            doc.setDrawColor(...COL.acento).setLineWidth(0.6).line(MARGEN, 27, derecha, 27);

            doc.setDrawColor(...COL.linea).setLineWidth(0.3).line(MARGEN, alto - 12, derecha, alto - 12);
            doc.setFontSize(7).setTextColor(...COL.tenue);
            doc.text(textoPdf(MARCA.nombre + ' · Documento generado desde el sistema con los datos vigentes al momento de su emisión. SAP es el stock oficial.'), MARGEN, alto - 7.5);
            doc.setFont('helvetica', 'bold').text('Página ' + p + ' de ' + total, derecha, alto - 7.5, { align: 'right' });
        }
    }

    function titulo(l, t, sub) {
        const { doc } = l;
        doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...COL.tinta);
        const lineas = doc.splitTextToSize(textoPdf(t), l.ancho - 2 * MARGEN);
        doc.text(lineas, MARGEN, TOPE + 5);
        let y = TOPE + 5 + (lineas.length - 1) * 6.5;
        if (sub) {
            doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...COL.tenue);
            const s = doc.splitTextToSize(textoPdf(sub), l.ancho - 2 * MARGEN);
            doc.text(s, MARGEN, y + 6);
            y += 6 + (s.length - 1) * 4;
        }
        return y + 5;
    }

    function cajaFiltros(l, y, inf) {
        const { doc } = l;
        const w = l.ancho - 2 * MARGEN;
        doc.setFontSize(8);
        const texto = inf.filtros.length ? inf.filtros.map(f => f.etiqueta + ': ' + f.valor) : ['Sin filtros: todos los registros a los que tiene acceso.'];
        const lineas = texto.flatMap(t => doc.splitTextToSize(textoPdf(t), w - 8));
        const alto = 8 + lineas.length * 3.4;
        doc.setFillColor(...COL.alterna).setDrawColor(...COL.linea).setLineWidth(0.2).roundedRect(MARGEN, y, w, alto, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...COL.marca);
        doc.text('FILTROS APLICADOS', MARGEN + 4, y + 5);
        doc.text('REGISTROS: ' + inf.filas.length.toLocaleString('es-CL'), MARGEN + w - 4, y + 5, { align: 'right' });
        doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...COL.tinta);
        doc.text(lineas, MARGEN + 4, y + 9.5, { lineHeightFactor: 1.2 });
        y += alto + 4;
        if (inf.aviso) {
            const a = doc.splitTextToSize(textoPdf('Aviso: ' + inf.aviso), w - 8);
            const h = 3.6 + a.length * 3.4;
            doc.setFillColor(...TONOS.warn.fondo).roundedRect(MARGEN, y, w, h, 1.5, 1.5, 'F');
            doc.setTextColor(...TONOS.warn.texto).text(a, MARGEN + 4, y + 4.4, { lineHeightFactor: 1.2 });
            y += h + 4;
        }
        return y;
    }

    function tarjetas(l, y, ind) {
        if (!ind.length) return y;
        const { doc } = l;
        const porFila = Math.min(ind.length, l.ancho > 250 ? 6 : 4);
        const gap = 3;
        const w = (l.ancho - 2 * MARGEN - gap * (porFila - 1)) / porFila;
        ind.forEach((k, i) => {
            const x = MARGEN + (i % porFila) * (w + gap);
            const yy = y + Math.floor(i / porFila) * 19;
            const tono = TONOS[k.tono || 'info'];
            doc.setFillColor(255, 255, 255).setDrawColor(...COL.linea).setLineWidth(0.25).roundedRect(x, yy, w, 16, 1.5, 1.5, 'FD');
            doc.setFillColor(...tono.texto).rect(x, yy + 1.5, 1.2, 13, 'F');
            doc.setFont('helvetica', 'bold').setFontSize(6.5).setTextColor(...COL.tenue);
            doc.text(doc.splitTextToSize(textoPdf(k.etiqueta.toUpperCase()), w - 6)[0] || '', x + 4, yy + 5.5);
            doc.setFontSize(12.5).setTextColor(...COL.tinta);
            doc.text(doc.splitTextToSize(textoPdf(k.valor), w - 6)[0] || '', x + 4, yy + 12.5);
        });
        return y + Math.ceil(ind.length / porFila) * 19 + 2;
    }

    function estiloBase(vertical) {
        return {
            font: 'helvetica', fontSize: vertical ? 8 : 7.5, textColor: COL.tinta, lineColor: COL.linea, lineWidth: 0.1,
            cellPadding: { top: 1.7, bottom: 1.7, left: 1.8, right: 1.8 }, overflow: 'linebreak', valign: 'top'
        };
    }
    function colorearTono(data, tono) {
        if (!tono || !TONOS[tono]) return;
        data.cell.styles.textColor = TONOS[tono].texto;
        data.cell.styles.fillColor = TONOS[tono].fondo;
        data.cell.styles.fontStyle = 'bold';
    }
    function margenTabla() { return { top: TOPE + 1, bottom: PIE, left: MARGEN, right: MARGEN }; }

    function tablaPrincipal(l, y, inf) {
        const columnas = inf.columnas.filter(c => c.enPdf !== false);
        const vertical = l.ancho < l.alto;
        const disponible = l.ancho - 2 * MARGEN;
        const suma = columnas.reduce((s, c) => s + (c.ancho || 1), 0);
        window.autoTable(l.doc, {
            startY: y,
            head: [columnas.map(c => textoPdf(c.titulo))],
            body: inf.filas.map(f => columnas.map(c => txt(c.valor(f), c.tipo))),
            showHead: 'everyPage',
            rowPageBreak: 'avoid',
            margin: margenTabla(),
            styles: estiloBase(vertical),
            headStyles: { fillColor: COL.marca, textColor: [255, 255, 255], fontStyle: 'bold', valign: 'middle', fontSize: vertical ? 8 : 7.5 },
            alternateRowStyles: { fillColor: COL.alterna },
            columnStyles: Object.fromEntries(columnas.map((c, i) => [i, { cellWidth: disponible * (c.ancho || 1) / suma, halign: c.tipo === 'numero' ? 'right' : 'left' }])),
            didParseCell: data => {
                const c = columnas[data.column.index];
                if (!c) return;
                if (data.section === 'head' && c.tipo === 'numero') data.cell.styles.halign = 'right';
                if (data.section !== 'body' || !c.tono) return;
                const f = inf.filas[data.row.index];
                if (f !== undefined) colorearTono(data, c.tono(f));
            }
        });
    }

    function tablasResumen(l, inf) {
        (inf.resumenes || []).forEach(r => {
            let y = asegurarEspacio(l, finalY(l.doc) + 9, 26);
            l.doc.setFillColor(...COL.acento).rect(MARGEN, y - 3.6, 1.2, 5, 'F');
            l.doc.setFont('helvetica', 'bold').setFontSize(10.5).setTextColor(...COL.marca);
            l.doc.text(textoPdf(r.titulo), MARGEN + 3.5, y);
            y += 2.5;
            if (!r.filas.length) {
                l.doc.setFont('helvetica', 'italic').setFontSize(8).setTextColor(...COL.tenue);
                l.doc.text('Sin registros.', MARGEN + 3.5, y + 4);
                l.doc.lastAutoTable = { finalY: y + 6 };
                return;
            }
            const disponible = l.ancho - 2 * MARGEN;
            const suma = r.columnas.reduce((s, c) => s + (c.ancho || 1), 0);
            const anchoTabla = Math.min(disponible, r.anchoMax || disponible);
            window.autoTable(l.doc, {
                startY: y,
                head: [r.columnas.map(c => textoPdf(c.titulo))],
                body: r.filas.map(f => f.map((v, i) => txt(v, r.columnas[i].tipo))),
                foot: r.total ? [r.total.map((v, i) => txt(v, r.columnas[i].tipo))] : undefined,
                showHead: 'everyPage',
                showFoot: 'lastPage',
                rowPageBreak: 'avoid',
                tableWidth: anchoTabla,
                margin: margenTabla(),
                styles: estiloBase(true),
                headStyles: { fillColor: COL.marca, textColor: [255, 255, 255], fontStyle: 'bold' },
                footStyles: { fillColor: COL.suave, textColor: COL.tinta, fontStyle: 'bold' },
                alternateRowStyles: { fillColor: COL.alterna },
                columnStyles: Object.fromEntries(r.columnas.map((c, i) => [i, { cellWidth: anchoTabla * (c.ancho || 1) / suma, halign: c.tipo === 'numero' ? 'right' : 'left' }])),
                didParseCell: d => {
                    const c = r.columnas[d.column.index];
                    if (c && d.section !== 'body' && c.tipo === 'numero') d.cell.styles.halign = 'right';
                }
            });
        });
    }

    function notas(l, lista) {
        if (!lista || !lista.length) return;
        const { doc } = l;
        doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...COL.tenue);
        let y = asegurarEspacio(l, finalY(doc) + 7, 10);
        lista.forEach(n => {
            const lineas = doc.splitTextToSize(textoPdf(n), l.ancho - 2 * MARGEN);
            y = asegurarEspacio(l, y, lineas.length * 3.5);
            doc.text(lineas, MARGEN, y);
            y += lineas.length * 3.5 + 1.5;
        });
    }

    function generarPdf(inf, ctx, logo) {
        const horizontal = inf.columnas.filter(c => c.enPdf !== false).length > 6;
        const doc = new window.jspdf.jsPDF({ orientation: horizontal ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
        doc.setProperties({ title: textoPdf(inf.titulo), subject: textoPdf(inf.subtitulo || inf.titulo), creator: MARCA.nombre, author: textoPdf(ctx.usuario || MARCA.nombre) });
        doc.setLanguage('es-CL');
        const l = { doc, ancho: doc.internal.pageSize.getWidth(), alto: doc.internal.pageSize.getHeight() };
        let y = titulo(l, inf.titulo, inf.subtitulo);
        y = cajaFiltros(l, y, inf);
        y = tarjetas(l, y, inf.indicadores);
        if (!inf.filas.length) {
            doc.setFillColor(...COL.alterna).setDrawColor(...COL.linea).roundedRect(MARGEN, y + 2, l.ancho - 2 * MARGEN, 18, 2, 2, 'FD');
            doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...COL.tinta);
            doc.text('No hay registros que coincidan con los filtros aplicados.', l.ancho / 2, y + 12.5, { align: 'center' });
            doc.lastAutoTable = { finalY: y + 20 };
        } else {
            tablaPrincipal(l, y, inf);
            tablasResumen(l, inf);
        }
        notas(l, inf.notas);
        marcos(l, ctx, logo);
        return doc.output('blob');
    }

    // ===================================================================== descarga y orquestacion

    function descargar(blob, nombre) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    function nombreArchivo(base, ext, fechaGen) {
        const d = fechaGen;
        const sello = d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + '_' + dos(d.getHours()) + dos(d.getMinutes());
        return base.replace(/[^A-Za-z0-9_-]+/g, '_') + '_' + sello + '.' + ext;
    }

    // Une las paginas de una ruta de api/insumos (100 por pagina) hasta el total; sin repetir ids si algo cambia en medio.
    async function traerTodo(ruta, filtros, progreso) {
        const porId = new Map();
        let total = null, primerTotal = null, truncado = false;
        for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
            const r = await Ins.api(ruta, { query: Object.assign({}, filtros, { pagina, porPagina: POR_PAGINA }) });
            if (primerTotal === null) primerTotal = r.total;
            total = r.total;
            r.items.forEach(x => porId.set(x.id, x));
            progreso('Descargando ' + porId.size.toLocaleString('es-CL') + ' de ' + total.toLocaleString('es-CL') + '…');
            if (r.items.length < POR_PAGINA || pagina * POR_PAGINA >= total) break;
            if (pagina === MAX_PAGINAS) truncado = true;
        }
        let aviso = null;
        if (truncado) aviso = 'El informe se limitó a ' + (MAX_PAGINAS * POR_PAGINA).toLocaleString('es-CL') + ' registros. Acote los filtros para ver el resto.';
        else if (primerTotal !== total) aviso = 'Los registros cambiaron mientras se generaba el informe; vuelva a exportarlo si necesita la foto exacta.';
        return { items: Array.from(porId.values()), aviso };
    }

    function opcionTexto(sel) {
        const o = sel && sel.options[sel.selectedIndex];
        return o ? o.text : '';
    }

    function contar(filas, clave) {
        const m = new Map();
        filas.forEach(f => { const k = clave(f); m.set(k, (m.get(k) || 0) + 1); });
        return m;
    }

    // Resumen por insumo: registros y cantidad por codigo + unidad (no se suman unidades distintas).
    function porInsumo(filas) {
        const m = new Map();
        filas.forEach(f => {
            const k = f.itemCode + '\u0000' + (f.unidad || '');
            const g = m.get(k) || { itemCode: f.itemCode, descripcion: f.descripcion, unidad: f.unidad || '', registros: 0, cantidad: 0 };
            g.registros++;
            g.cantidad += Number(f.cantidad) || 0;
            m.set(k, g);
        });
        return Array.from(m.values()).sort((a, b) => a.itemCode.localeCompare(b.itemCode, 'es'));
    }

    function empresaEtiqueta(valor) {
        return valor === 'FARET' ? 'FARET' : valor === 'INNPACK' ? 'INNPACK' : 'FARET e INNPACK';
    }

    // ---------- Registro de consumos: capturas de planta y consumos registrados ----------

    const ESTADO_CAPTURA = { PENDIENTE: ['Pendiente', 'warn'], APROBADA: ['Aprobada', 'ok'], RECHAZADA: ['Rechazada', 'danger'] };
    function estadoSalida(s) {
        if (s.estado === 'ANULADA') return ['Anulada', 'danger'];
        if (s.absorbidaBaseId) return ['Conciliada', 'ok'];
        if (s.contabilizadaSap) return ['En SAP', 'info'];
        return ['Pre-consumo', 'warn'];
    }

    async function informeConsumos(progreso) {
        const tab = (document.querySelector('.admin-tab.is-active') || {}).dataset?.tab || 'capturas';
        const f = {
            empresa: $('fEmpresa').value,
            texto: $('fTexto').value.trim(),
            desde: $('fDesde').value,
            hasta: $('fHasta').value,
            estado: $('fEstado').value,
            np: $('fNp') ? $('fNp').value.trim() : ''
        };
        if (f.np && !/^\d{1,10}$/.test(f.np)) throw new Error('La NP debe tener solo números (hasta 10 dígitos).');
        if (f.desde && f.hasta && f.desde > f.hasta) throw new Error('La fecha «Desde» no puede ser posterior a «Hasta».');
        const filtros = [];
        if (f.empresa) filtros.push({ etiqueta: 'Empresa', valor: opcionTexto($('fEmpresa')) });
        if (f.np) filtros.push({ etiqueta: 'NP', valor: f.np });
        if (f.texto) filtros.push({ etiqueta: 'Búsqueda', valor: f.texto });
        if (f.desde) filtros.push({ etiqueta: 'Desde', valor: textoDe(f.desde, 'fecha') });
        if (f.hasta) filtros.push({ etiqueta: 'Hasta', valor: textoDe(f.hasta, 'fecha') });
        if (f.estado) filtros.push({ etiqueta: 'Estado', valor: opcionTexto($('fEstado')) });

        const { items, aviso } = await traerTodo(tab, f, progreso);
        const base = { filtros, aviso, empresa: empresaEtiqueta(f.empresa) };

        if (tab === 'capturas') {
            const n = contar(items, c => c.estado);
            const vigentes = items.filter(c => c.estado !== 'RECHAZADA');
            const insumos = porInsumo(vigentes);
            return Object.assign(base, {
                titulo: 'Capturas de planta',
                subtitulo: 'Consumos informados desde el formulario QR de planta, con su estado de revisión.',
                archivo: 'Insumos_Capturas' + (f.empresa ? '_' + f.empresa : '') + (f.np ? '_NP' + f.np : ''),
                columnas: [
                    { titulo: 'Recibida', tipo: 'fechaHora', valor: c => c.creadoEn, ancho: 1.1 },
                    { titulo: 'Empresa', valor: c => c.empresa, ancho: 0.8 },
                    { titulo: 'NP', valor: c => c.np, ancho: 0.7 },
                    { titulo: 'Código', valor: c => c.itemCode, ancho: 0.9 },
                    { titulo: 'Descripción', valor: c => c.descripcion, ancho: 2 },
                    { titulo: 'Cantidad', tipo: 'numero', valor: c => c.cantidad, ancho: 0.8 },
                    { titulo: 'Unidad', valor: c => c.unidad, ancho: 0.6 },
                    { titulo: 'Operador', valor: c => c.operador, ancho: 1.2 },
                    { titulo: 'Observación', valor: c => c.estado === 'RECHAZADA' && c.motivoRechazo ? 'Rechazo: ' + c.motivoRechazo : c.observacion, ancho: 1.8 },
                    { titulo: 'Estado', valor: c => (ESTADO_CAPTURA[c.estado] || [c.estado])[0], tono: c => (ESTADO_CAPTURA[c.estado] || [])[1], ancho: 0.8 },
                    { titulo: 'Folio salida', valor: c => c.salidaFolio, ancho: 0.8 },
                    { titulo: 'Revisado por', valor: c => c.revisadoPor, enPdf: false },
                    { titulo: 'Revisado el', tipo: 'fechaHora', valor: c => c.revisadoEn, enPdf: false },
                    { titulo: 'Motivo rechazo', valor: c => c.motivoRechazo, enPdf: false }
                ],
                filas: items,
                indicadores: [
                    { etiqueta: 'Capturas', valor: items.length.toLocaleString('es-CL'), numero: items.length, tono: 'info' },
                    { etiqueta: 'Pendientes', valor: (n.get('PENDIENTE') || 0).toLocaleString('es-CL'), numero: n.get('PENDIENTE') || 0, tono: 'warn' },
                    { etiqueta: 'Aprobadas', valor: (n.get('APROBADA') || 0).toLocaleString('es-CL'), numero: n.get('APROBADA') || 0, tono: 'ok' },
                    { etiqueta: 'Rechazadas', valor: (n.get('RECHAZADA') || 0).toLocaleString('es-CL'), numero: n.get('RECHAZADA') || 0, tono: 'danger' }
                ],
                resumenes: [{
                    titulo: 'Cantidad informada por insumo (excluye rechazadas)',
                    columnas: [{ titulo: 'Código', ancho: 1 }, { titulo: 'Descripción', ancho: 3 }, { titulo: 'Unidad', ancho: 0.7 },
                        { titulo: 'Capturas', tipo: 'numero', ancho: 0.8 }, { titulo: 'Cantidad', tipo: 'numero', ancho: 1 }],
                    filas: insumos.map(g => [g.itemCode, g.descripcion, g.unidad, g.registros, g.cantidad]),
                    total: ['Total', '', '', vigentes.length, ''],
                    anchoMax: 190
                }],
                notas: ['Las capturas pendientes todavía no descuentan stock: se convierten en consumo registrado al aprobarse.']
            });
        }

        const n = contar(items, s => s.estado);
        const registradas = items.filter(s => s.estado !== 'ANULADA');
        const pendSap = registradas.filter(s => !s.contabilizadaSap && !s.absorbidaBaseId).length;
        const insumos = porInsumo(registradas);
        const porBodega = Array.from(contar(registradas, s => s.empresa + ' · ' + s.bodega).entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
        const porNp = new Map();
        registradas.forEach(s => {
            const k = s.np || '';
            const g = porNp.get(k) || { registros: 0, insumos: new Set() };
            g.registros++;
            g.insumos.add(s.itemCode + '\u0000' + (s.unidad || ''));
            porNp.set(k, g);
        });
        const filasNp = Array.from(porNp.entries())
            .sort((a, b) => (a[0] === '') - (b[0] === '') || a[0].localeCompare(b[0], 'es', { numeric: true }))
            .map(([k, g]) => [k || '(sin NP)', g.registros, g.insumos.size]);
        return Object.assign(base, {
            titulo: 'Consumos registrados',
            subtitulo: 'Salidas de insumos registradas en Workspace (doble control previo a SAP; nada se escribe en SAP).',
            archivo: 'Insumos_Consumos' + (f.empresa ? '_' + f.empresa : '') + (f.np ? '_NP' + f.np : ''),
            columnas: [
                { titulo: 'Folio', valor: s => s.folio, ancho: 0.9 },
                { titulo: 'Fecha', tipo: 'fecha', valor: s => s.fechaSalida, ancho: 0.8 },
                { titulo: 'Empresa', valor: s => s.empresa, ancho: 0.8 },
                { titulo: 'NP', valor: s => s.np, ancho: 0.7 },
                { titulo: 'Código', valor: s => s.itemCode, ancho: 0.9 },
                { titulo: 'Descripción', valor: s => s.descripcion, ancho: 2 },
                { titulo: 'Bodega', valor: s => s.bodega, ancho: 0.7 },
                { titulo: 'Cantidad', tipo: 'numero', valor: s => s.cantidad, ancho: 0.8 },
                { titulo: 'Unidad', valor: s => s.unidad, ancho: 0.6 },
                { titulo: 'Operador', valor: s => (s.operador || '') + (s.capturaId ? ' (captura #' + s.capturaId + ')' : ''), ancho: 1.3 },
                { titulo: 'Estado', valor: s => estadoSalida(s)[0], tono: s => estadoSalida(s)[1], ancho: 0.9 },
                { titulo: 'Ref. SAP', valor: s => s.referenciaSap, ancho: 0.8 },
                { titulo: 'Observación', valor: s => s.estado === 'ANULADA' && s.motivoAnulacion ? 'Anulado: ' + s.motivoAnulacion : s.observacion, enPdf: false },
                { titulo: 'En SAP', valor: s => s.contabilizadaSap ? 'Sí' : 'No', enPdf: false },
                { titulo: 'Marcado en SAP por', valor: s => s.contabilizadaPor, enPdf: false },
                { titulo: 'Marcado en SAP el', tipo: 'fechaHora', valor: s => s.contabilizadaEn, enPdf: false },
                { titulo: 'Registrado por', valor: s => s.creadoPor, enPdf: false },
                { titulo: 'Registrado el', tipo: 'fechaHora', valor: s => s.creadoEn, enPdf: false },
                { titulo: 'Anulado por', valor: s => s.anuladoPor, enPdf: false },
                { titulo: 'Anulado el', tipo: 'fechaHora', valor: s => s.anuladoEn, enPdf: false }
            ],
            filas: items,
            indicadores: [
                { etiqueta: 'Consumos', valor: items.length.toLocaleString('es-CL'), numero: items.length, tono: 'info' },
                { etiqueta: 'Vigentes', valor: registradas.length.toLocaleString('es-CL'), numero: registradas.length, tono: 'ok' },
                { etiqueta: 'Pendientes en SAP', valor: pendSap.toLocaleString('es-CL'), numero: pendSap, tono: 'warn' },
                { etiqueta: 'Anulados', valor: (n.get('ANULADA') || 0).toLocaleString('es-CL'), numero: n.get('ANULADA') || 0, tono: 'danger' }
            ],
            resumenes: [
                {
                    titulo: 'Consumo por insumo (excluye anulados)',
                    columnas: [{ titulo: 'Código', ancho: 1 }, { titulo: 'Descripción', ancho: 3 }, { titulo: 'Unidad', ancho: 0.7 },
                        { titulo: 'Registros', tipo: 'numero', ancho: 0.8 }, { titulo: 'Cantidad', tipo: 'numero', ancho: 1 }],
                    filas: insumos.map(g => [g.itemCode, g.descripcion, g.unidad, g.registros, g.cantidad]),
                    total: ['Total', '', '', registradas.length, ''],
                    anchoMax: 190
                },
                {
                    titulo: 'Consumo por NP (excluye anulados)',
                    columnas: [{ titulo: 'NP', ancho: 1.2 }, { titulo: 'Registros', tipo: 'numero', ancho: 1 }, { titulo: 'Insumos distintos', tipo: 'numero', ancho: 1.2 }],
                    filas: filasNp,
                    total: ['Total', registradas.length, ''],
                    anchoMax: 120
                },
                {
                    titulo: 'Registros por empresa y bodega (excluye anulados)',
                    columnas: [{ titulo: 'Empresa · Bodega', ancho: 2 }, { titulo: 'Registros', tipo: 'numero', ancho: 1 }],
                    filas: porBodega,
                    total: ['Total', registradas.length],
                    anchoMax: 100
                }
            ],
            notas: [
                'Pendientes en SAP: consumos vigentes que aún no se marcan como contabilizados en SAP ni están conciliados.',
                'Las cantidades se resumen por código y unidad; no se suman unidades distintas.'
            ]
        });
    }

    // ---------- Control de stock: articulos SAP de un grupo cruzados con los consumos ----------

    async function informeStock(progreso) {
        const empresa = $('sEmpresa').value;
        const grupo = $('sGrupo').value;
        const texto = $('sTexto').value.trim();
        const conStock = $('sConStock').checked;
        if (!grupo) throw new Error('Selecciona un grupo SAP para exportar.');
        if (texto && texto.length < 3) throw new Error('La búsqueda debe tener al menos 3 caracteres.');
        const nombreGrupo = opcionTexto($('sGrupo'));

        const filas = [];
        let articulos = 0, consultadoEn = null, truncado = false, sinCantidades = 0;
        for (let pagina = 1; pagina <= MAX_PAGINAS_SAP; pagina++) {
            progreso('Consultando SAP: página ' + pagina + ' (' + articulos.toLocaleString('es-CL') + ' artículos)…');
            const r = await Ins.sap('listar', { empresa, grupo, texto, conStock: conStock ? '1' : '', pagina });
            consultadoEn = consultadoEn || r.consultadoEn;
            r.items.forEach(a => {
                articulos++;
                if (a.sinCantidades) sinCantidades++;
                const bodegas = a.bodegas.length ? a.bodegas : [null];
                bodegas.forEach(b => filas.push({
                    itemCode: a.itemCode, itemName: a.itemName, unidad: a.unidad,
                    bodega: b ? b.bodega : '',
                    stockSap: a.sinCantidades ? null : (b ? b.stockSap : 0),
                    registrados: b ? b.registrados : 0,
                    pendientesSap: b ? b.pendientesSap : 0,
                    preliminar: b ? b.preliminar : (a.sinCantidades ? null : 0),
                    porAprobar: a.cantidadPorAprobar || 0,
                    capturasPorAprobar: a.capturasPorAprobar || 0,
                    ultimoConsumo: a.ultimoConsumo
                }));
            });
            if (!r.hayMas) break;
            if (pagina === MAX_PAGINAS_SAP) truncado = true;
        }

        const conStockSap = new Set(filas.filter(x => (x.stockSap || 0) > 0).map(x => x.itemCode)).size;
        const negativos = filas.filter(x => x.preliminar !== null && x.preliminar < 0).length;
        const conPendientes = filas.filter(x => x.pendientesSap > 0).length;
        const filtros = [
            { etiqueta: 'Empresa', valor: opcionTexto($('sEmpresa')) },
            { etiqueta: 'Grupo SAP', valor: nombreGrupo }
        ];
        if (texto) filtros.push({ etiqueta: 'Búsqueda', valor: texto });
        if (conStock) filtros.push({ etiqueta: 'Solo con stock', valor: 'Sí' });
        const avisos = [];
        if (truncado) avisos.push('El informe se limitó a ' + (MAX_PAGINAS_SAP * 20) + ' artículos del grupo. Acote la búsqueda para ver el resto.');
        if (sinCantidades) avisos.push(sinCantidades + ' artículo(s) sin cantidades informadas por SAP.');

        return {
            titulo: 'Control de stock de insumos',
            subtitulo: 'Stock SAP leído el ' + (consultadoEn ? textoDe(consultadoEn, 'fechaHora') : '—') + ', cruzado con los consumos registrados en Workspace.',
            archivo: 'Insumos_Stock_' + empresa + '_' + nombreGrupo.replace(/\s*\(\d+\)\s*$/, ''),
            empresa: empresaEtiqueta(empresa),
            filtros,
            aviso: avisos.join(' ') || null,
            columnas: [
                { titulo: 'Código', valor: x => x.itemCode, ancho: 1 },
                { titulo: 'Descripción', valor: x => x.itemName, ancho: 2.8 },
                { titulo: 'Unidad', valor: x => x.unidad, ancho: 0.6 },
                { titulo: 'Bodega', valor: x => x.bodega, ancho: 0.7 },
                { titulo: 'Stock SAP', tipo: 'numero', valor: x => x.stockSap, ancho: 0.9 },
                { titulo: 'Consumos registrados', tipo: 'numero', valor: x => x.registrados, ancho: 1 },
                { titulo: 'Pendientes en SAP', tipo: 'numero', valor: x => x.pendientesSap, ancho: 1, tono: x => x.pendientesSap > 0 ? 'warn' : null },
                { titulo: 'Stock preliminar', tipo: 'numero', valor: x => x.preliminar, ancho: 1, tono: x => x.preliminar !== null && x.preliminar < 0 ? 'danger' : null },
                { titulo: 'Grupo', valor: () => nombreGrupo, enPdf: false },
                { titulo: 'Cantidad por aprobar', tipo: 'numero', valor: x => x.porAprobar, enPdf: false },
                { titulo: 'Capturas por aprobar', tipo: 'numero', valor: x => x.capturasPorAprobar, enPdf: false },
                { titulo: 'Último consumo', tipo: 'fecha', valor: x => x.ultimoConsumo, enPdf: false }
            ],
            filas,
            indicadores: [
                { etiqueta: 'Artículos', valor: articulos.toLocaleString('es-CL'), numero: articulos, tono: 'info' },
                { etiqueta: 'Con stock SAP', valor: conStockSap.toLocaleString('es-CL'), numero: conStockSap, tono: 'ok' },
                { etiqueta: 'Bodegas con pendientes', valor: conPendientes.toLocaleString('es-CL'), numero: conPendientes, tono: 'warn' },
                { etiqueta: 'Preliminar negativo', valor: negativos.toLocaleString('es-CL'), numero: negativos, tono: 'danger' }
            ],
            resumenes: [],
            notas: [
                'Stock preliminar = stock SAP - consumos registrados que aún no están contabilizados en SAP. Los consumos marcados «En SAP» ya están descontados por SAP y no se restan de nuevo.',
                'Las capturas por aprobar todavía no descuentan. SAP es el stock oficial: desde Workspace nada se escribe en SAP.'
            ]
        };
    }

    // ---------- botones ----------

    function iniciar() {
        const caja = $('exportarInsumos');
        if (!caja) return;
        const vista = caja.dataset.vista;
        const usuario = caja.dataset.usuario || '';
        const estado = $('estadoExportar');
        const aviso = $(vista === 'stock' ? 'alertaStock' : 'alertaConsumos');
        const botones = caja.querySelectorAll('[data-exportar]');
        let ocupado = false;

        botones.forEach(b => b.addEventListener('click', async () => {
            if (ocupado) return;
            ocupado = true;
            const formato = b.dataset.exportar;
            botones.forEach(x => { x.disabled = true; });
            Ins.alerta(aviso, '');
            const progreso = t => { estado.textContent = t; };
            try {
                const cargaLibreria = formato === 'pdf' ? Promise.all([cargarJsPdf(), cargarLogo()]) : Promise.resolve([null, null]);
                const inf = vista === 'stock' ? await informeStock(progreso) : await informeConsumos(progreso);
                progreso('Generando ' + (formato === 'pdf' ? 'PDF' : 'Excel') + '…');
                const [, logo] = await cargaLibreria;
                const ctx = { generado: new Date(), usuario, empresa: inf.empresa };
                const blob = formato === 'pdf' ? generarPdf(inf, ctx, logo) : generarXlsx(inf, ctx);
                descargar(blob, nombreArchivo(inf.archivo, formato === 'pdf' ? 'pdf' : 'xlsx', ctx.generado));
                progreso(inf.filas.length.toLocaleString('es-CL') + ' registro(s) exportados.');
            } catch (err) {
                progreso('');
                Ins.alerta(aviso, 'No se pudo exportar: ' + (err && err.message ? err.message : 'error desconocido.'));
            } finally {
                ocupado = false;
                botones.forEach(x => { x.disabled = false; });
            }
        }));
    }

    // Expuesto solo para pruebas (generadores puros, sin red).
    window.InsExport = { generarXlsx, generarPdf, cargarJsPdf, textoPdf, crc32 };
    iniciar();
})();
