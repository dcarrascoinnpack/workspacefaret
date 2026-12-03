// Recorrido guiado del portal (window.wsRecorrido(pasos)). Sin dependencias.
// pasos = [{ selector, titulo, texto }]. Un paso cuyo elemento no existe o no se ve se omite solo, así que
// cada usuario recorre únicamente lo que tiene en pantalla. Solo presentación: no ejecuta acciones.
(function () {
    'use strict';

    function visible(selector) {
        var lista = document.querySelectorAll(selector);
        for (var k = 0; k < lista.length; k++) {
            var r = lista[k].getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return lista[k];
        }
        return null;
    }

    function el(tag, clase, texto) {
        var n = document.createElement(tag);
        if (clase) n.className = clase;
        if (texto !== undefined) n.textContent = texto;
        return n;
    }

    window.wsRecorrido = function (pasos) {
        pasos = (pasos || []).filter(function (p) { return p && p.selector && visible(p.selector); });
        if (!pasos.length || document.querySelector('.rec-capa')) return;

        var i = 0;
        var focoPrevio = document.activeElement;
        var capa = el('div', 'rec-capa');
        var anillo = el('div', 'rec-anillo');
        var globo = el('div', 'rec-globo');
        globo.setAttribute('role', 'dialog');
        globo.setAttribute('aria-modal', 'true');
        var titulo = el('strong');
        var texto = el('p');
        var pie = el('div', 'rec-pie');
        var cuenta = el('span', 'rec-cuenta');
        var salir = el('button', 'nov-btn', 'Salir');
        var atras = el('button', 'nov-btn', 'Anterior');
        var sig = el('button', 'nov-btn primario', 'Siguiente');
        salir.type = atras.type = sig.type = 'button';
        pie.appendChild(cuenta); pie.appendChild(salir); pie.appendChild(atras); pie.appendChild(sig);
        globo.appendChild(titulo); globo.appendChild(texto); globo.appendChild(pie);
        document.body.appendChild(capa); document.body.appendChild(anillo); document.body.appendChild(globo);

        function colocar() {
            var obj = visible(pasos[i].selector);
            if (!obj) return;
            var r = obj.getBoundingClientRect();
            anillo.style.left = (r.left - 6) + 'px';
            anillo.style.top = (r.top - 6) + 'px';
            anillo.style.width = (r.width + 12) + 'px';
            anillo.style.height = (r.height + 12) + 'px';
            var alto = globo.offsetHeight, ancho = globo.offsetWidth;
            var abajo = r.bottom + 14 + alto < window.innerHeight;
            var arriba = r.top - 14 - alto > 0;
            var top = abajo ? r.bottom + 14 : (arriba ? r.top - 14 - alto : Math.max(12, window.innerHeight - alto - 12));
            var left = Math.max(12, Math.min(r.left, window.innerWidth - ancho - 12));
            globo.style.top = top + 'px';
            globo.style.left = left + 'px';
        }

        function mostrar(n) {
            i = Math.max(0, Math.min(pasos.length - 1, n));
            var obj = visible(pasos[i].selector);
            if (obj && obj.scrollIntoView) obj.scrollIntoView({ block: 'center', inline: 'nearest' });
            titulo.textContent = pasos[i].titulo;
            texto.textContent = pasos[i].texto;
            cuenta.textContent = (i + 1) + ' de ' + pasos.length;
            atras.style.visibility = i === 0 ? 'hidden' : 'visible';
            sig.textContent = i === pasos.length - 1 ? 'Terminar' : 'Siguiente';
            colocar();
            sig.focus();
        }

        function terminar() {
            document.removeEventListener('keydown', teclas, true);
            window.removeEventListener('resize', colocar);
            window.removeEventListener('scroll', colocar, true);
            capa.remove(); anillo.remove(); globo.remove();
            if (focoPrevio && focoPrevio.focus) focoPrevio.focus();
        }

        function teclas(e) {
            if (e.key === 'Escape') { e.preventDefault(); terminar(); }
            else if (e.key === 'ArrowRight') mostrar(i + 1);
            else if (e.key === 'ArrowLeft') mostrar(i - 1);
            else if (e.key === 'Tab') {   // el foco no sale del globo
                var b = [salir, atras, sig].filter(function (x) { return x.style.visibility !== 'hidden'; });
                var idx = b.indexOf(document.activeElement);
                e.preventDefault();
                b[(idx + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
            }
        }

        salir.addEventListener('click', terminar);
        atras.addEventListener('click', function () { mostrar(i - 1); });
        sig.addEventListener('click', function () { if (i === pasos.length - 1) terminar(); else mostrar(i + 1); });
        document.addEventListener('keydown', teclas, true);
        window.addEventListener('resize', colocar);
        window.addEventListener('scroll', colocar, true);
        mostrar(0);
    };
})();
