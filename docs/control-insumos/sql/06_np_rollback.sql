-- ============================================================
-- Control de Insumos - 06 ROLLBACK de la columna np
-- ============================================================
-- Quita indice, CHECK y columna np de ins_capturas e ins_salidas.
-- ANTES: volver a publicar la API anterior (la nueva falla sin la columna).
-- Se niega a quitar la columna si ya hay NP cargadas, salvo @forzar = 1
-- (en ese caso las NP se pierden; los consumos y capturas NO se tocan).
-- Atomico e idempotente. Texto ASCII.
-- ============================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @forzar BIT = 0;      -- <== cambiar a 1 SOLO si se acepta perder las NP cargadas

IF DB_NAME() <> N'formularios_db'
BEGIN
    RAISERROR('Conectarse a formularios_db antes de ejecutar el rollback.', 16, 1);
    RETURN;
END

BEGIN TRY
BEGIN TRANSACTION;

DECLARE @conNp BIGINT = 0;
IF COL_LENGTH(N'dbo.ins_capturas', N'np') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = @n + COUNT_BIG(*) FROM dbo.ins_capturas WHERE np IS NOT NULL;', N'@n BIGINT OUTPUT', @n = @conNp OUTPUT;
IF COL_LENGTH(N'dbo.ins_salidas', N'np') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = @n + COUNT_BIG(*) FROM dbo.ins_salidas WHERE np IS NOT NULL;', N'@n BIGINT OUTPUT', @n = @conNp OUTPUT;

IF @conNp > 0 AND @forzar = 0
BEGIN
    RAISERROR('Hay %I64d fila(s) con NP cargada. No se quito nada (usar @forzar = 1 para aceptar perderlas).', 16, 1, @conNp);
END

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_capturas_np' AND object_id = OBJECT_ID(N'dbo.ins_capturas'))
    EXEC (N'DROP INDEX IX_ins_capturas_np ON dbo.ins_capturas;');
IF OBJECT_ID(N'dbo.CK_ins_capturas_np', N'C') IS NOT NULL
    EXEC (N'ALTER TABLE dbo.ins_capturas DROP CONSTRAINT CK_ins_capturas_np;');
IF COL_LENGTH(N'dbo.ins_capturas', N'np') IS NOT NULL
    EXEC (N'ALTER TABLE dbo.ins_capturas DROP COLUMN np;');

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_salidas_np' AND object_id = OBJECT_ID(N'dbo.ins_salidas'))
    EXEC (N'DROP INDEX IX_ins_salidas_np ON dbo.ins_salidas;');
IF OBJECT_ID(N'dbo.CK_ins_salidas_np', N'C') IS NOT NULL
    EXEC (N'ALTER TABLE dbo.ins_salidas DROP CONSTRAINT CK_ins_salidas_np;');
IF COL_LENGTH(N'dbo.ins_salidas', N'np') IS NOT NULL
    EXEC (N'ALTER TABLE dbo.ins_salidas DROP COLUMN np;');

COMMIT;
PRINT 'TERMINADO: columna np quitada de ins_capturas e ins_salidas.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    DECLARE @msg NVARCHAR(2048) = ERROR_MESSAGE();
    RAISERROR('ERROR en 06_np_rollback: %s. No se cambio nada.', 16, 1, @msg);
END CATCH
