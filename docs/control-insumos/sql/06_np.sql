-- ============================================================
-- Control de Insumos - 06 NP (nota de pedido) en capturas y salidas
-- ============================================================
-- Servidor: SAP_NEW (192.168.1.230)   Base: formularios_db
-- Ejecutar ANTES de publicar la API que lee/escribe la columna np.
--
-- * Agrega la columna OPCIONAL np VARCHAR(10) NULL (solo digitos) a:
--     dbo.ins_capturas  y  dbo.ins_salidas
--   mas un CHECK (solo digitos, 1 a 10) y un indice simple por np en cada tabla.
-- * No modifica ni borra datos: las filas existentes quedan con np = NULL.
-- * No toca el trigger, la vista ni otros objetos. Los GRANT de 05 son a nivel
--   de tabla y ya cubren la columna nueva (no hay que otorgar nada).
-- * ATOMICO (una transaccion) e IDEMPOTENTE (lo que ya existe se omite).
-- * Texto ASCII.
-- ============================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;

IF DB_NAME() <> N'formularios_db'
BEGIN
    RAISERROR('Conectarse a formularios_db antes de ejecutar este script. No se cambio nada.', 16, 1);
    RETURN;
END

IF OBJECT_ID(N'dbo.ins_capturas', N'U') IS NULL OR OBJECT_ID(N'dbo.ins_salidas', N'U') IS NULL
BEGIN
    RAISERROR('ERROR: faltan las tablas ins_capturas / ins_salidas. No se cambio nada.', 16, 1);
    RETURN;
END

DECLARE @filasCapturas BIGINT = (SELECT COUNT_BIG(*) FROM dbo.ins_capturas);
DECLARE @filasSalidas  BIGINT = (SELECT COUNT_BIG(*) FROM dbo.ins_salidas);

BEGIN TRY
BEGIN TRANSACTION;

-- ---------- ins_capturas ----------
IF COL_LENGTH(N'dbo.ins_capturas', N'np') IS NULL
BEGIN
    EXEC (N'ALTER TABLE dbo.ins_capturas ADD np VARCHAR(10) NULL;');
    PRINT 'OK: columna ins_capturas.np creada.';
END
ELSE PRINT 'YA EXISTE: columna ins_capturas.np (se omite).';

IF OBJECT_ID(N'dbo.CK_ins_capturas_np', N'C') IS NULL
BEGIN
    EXEC (N'ALTER TABLE dbo.ins_capturas WITH CHECK ADD CONSTRAINT CK_ins_capturas_np
            CHECK (np IS NULL OR (LEN(np) BETWEEN 1 AND 10 AND np NOT LIKE ''%[^0-9]%''));');
    PRINT 'OK: CHECK CK_ins_capturas_np creado.';
END
ELSE PRINT 'YA EXISTE: CK_ins_capturas_np (se omite).';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_capturas_np' AND object_id = OBJECT_ID(N'dbo.ins_capturas'))
BEGIN
    EXEC (N'CREATE INDEX IX_ins_capturas_np ON dbo.ins_capturas (np);');
    PRINT 'OK: indice IX_ins_capturas_np creado.';
END
ELSE PRINT 'YA EXISTE: IX_ins_capturas_np (se omite).';

-- ---------- ins_salidas ----------
IF COL_LENGTH(N'dbo.ins_salidas', N'np') IS NULL
BEGIN
    EXEC (N'ALTER TABLE dbo.ins_salidas ADD np VARCHAR(10) NULL;');
    PRINT 'OK: columna ins_salidas.np creada.';
END
ELSE PRINT 'YA EXISTE: columna ins_salidas.np (se omite).';

IF OBJECT_ID(N'dbo.CK_ins_salidas_np', N'C') IS NULL
BEGIN
    EXEC (N'ALTER TABLE dbo.ins_salidas WITH CHECK ADD CONSTRAINT CK_ins_salidas_np
            CHECK (np IS NULL OR (LEN(np) BETWEEN 1 AND 10 AND np NOT LIKE ''%[^0-9]%''));');
    PRINT 'OK: CHECK CK_ins_salidas_np creado.';
END
ELSE PRINT 'YA EXISTE: CK_ins_salidas_np (se omite).';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_salidas_np' AND object_id = OBJECT_ID(N'dbo.ins_salidas'))
BEGIN
    EXEC (N'CREATE INDEX IX_ins_salidas_np ON dbo.ins_salidas (np);');
    PRINT 'OK: indice IX_ins_salidas_np creado.';
END
ELSE PRINT 'YA EXISTE: IX_ins_salidas_np (se omite).';

-- ---------- Comprobacion dentro de la transaccion: no se perdio ni cambio ninguna fila ----------
IF (SELECT COUNT_BIG(*) FROM dbo.ins_capturas) <> @filasCapturas OR (SELECT COUNT_BIG(*) FROM dbo.ins_salidas) <> @filasSalidas
    RAISERROR('ERROR: cambio la cantidad de filas. Se revierte todo.', 16, 1);

COMMIT;
PRINT 'TERMINADO: 06_np aplicado.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    DECLARE @msg NVARCHAR(2048) = ERROR_MESSAGE();
    RAISERROR('ERROR en 06_np: %s. No se cambio nada.', 16, 1, @msg);
    RETURN;
END CATCH

-- ---------- Verificacion (solo lectura) ----------
SELECT t.name AS tabla, c.name AS columna, ty.name AS tipo, c.max_length AS largo, c.is_nullable AS admite_null
FROM sys.columns c
JOIN sys.tables t ON t.object_id = c.object_id
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
WHERE t.name IN ('ins_capturas', 'ins_salidas') AND c.name = 'np';

SELECT OBJECT_NAME(parent_object_id) AS tabla, name AS restriccion, is_disabled AS deshabilitada, is_not_trusted AS no_confiable
FROM sys.check_constraints WHERE name IN ('CK_ins_capturas_np', 'CK_ins_salidas_np');

SELECT OBJECT_NAME(object_id) AS tabla, name AS indice FROM sys.indexes WHERE name IN ('IX_ins_capturas_np', 'IX_ins_salidas_np');

-- (SQL dinamico: el lote se compila antes de que exista la columna np)
EXEC (N'SELECT ''ins_capturas'' AS tabla, COUNT_BIG(*) AS filas, SUM(CASE WHEN np IS NULL THEN 1 ELSE 0 END) AS sin_np FROM dbo.ins_capturas
UNION ALL
SELECT ''ins_salidas'', COUNT_BIG(*), SUM(CASE WHEN np IS NULL THEN 1 ELSE 0 END) FROM dbo.ins_salidas;');
