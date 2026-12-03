# Arma los dos paquetes de publicacion desde Git (no publica nada).
#   python docs/rediseno-workspace/publicacion/armar_paquetes.py <commit_seguridad> <commit_final>
# 1_seguridad : archivos de <commit_seguridad> respecto de la base publicada (BASE).
# 2_rediseno  : archivos de <commit_final> respecto de <commit_seguridad>.
# Los archivos van en CRLF (como en .70). Manifiesto: Tipo|Ruta|HashBaseLF|HashNuevo
import hashlib, os, shutil, subprocess, sys
BASE = 'cbdb5e9'   # = produccion .70 al 2026-12-03 (Etiquetas SAP publicada)
# auth/setup.php NO existe en produccion (se retiro tras la configuracion inicial): nunca se publica.
EXCLUIR = ('docs/', 'tests/', '.gitignore', 'CLAUDE.md', 'auth/setup.php')
aqui = os.path.dirname(os.path.abspath(__file__))
git = lambda *a: subprocess.run(['git', *a], capture_output=True, check=True).stdout
def armar(nombre, desde, hasta):
    dest = os.path.join(aqui, nombre)
    shutil.rmtree(os.path.join(dest, 'web'), ignore_errors=True)
    lineas = []
    for l in git('diff', '--name-status', desde, hasta).decode().splitlines():
        estado, ruta = l.split('\t')[0], l.split('\t')[-1]
        if ruta.startswith(EXCLUIR) or estado == 'D':
            continue
        nuevo = git('show', f'{hasta}:{ruta}').replace(b'\r\n', b'\n')
        binario = b'\0' in nuevo
        if not binario:
            nuevo = nuevo.replace(b'\n', b'\r\n')
        salida = os.path.join(dest, 'web', ruta)
        os.makedirs(os.path.dirname(salida), exist_ok=True)
        open(salida, 'wb').write(nuevo)
        if estado == 'A':
            lineas.append(f'NUEVO|{ruta}||{hashlib.sha256(nuevo).hexdigest()}')
        else:
            base = git('show', f'{desde}:{ruta}').replace(b'\r\n', b'\n')
            lineas.append(f'MODIFICADO|{ruta}|{hashlib.sha256(base).hexdigest()}|{hashlib.sha256(nuevo).hexdigest()}')
    open(os.path.join(dest, 'manifiesto_web.txt'), 'w', encoding='utf8', newline='\n').write('\n'.join(lineas) + '\n')
    print(nombre, len(lineas), 'archivos')
seg, fin = sys.argv[1], sys.argv[2]
armar('1_seguridad', BASE, seg)
armar('2_rediseno', seg, fin)
