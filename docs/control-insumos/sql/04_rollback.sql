-- ============================================================
-- Control de Insumos - 04 ROLLBACK (elimina SOLO objetos ins_)
-- ============================================================
-- DESTRUCTIVO para los datos de ins_*. Se niega a borrar si hay filas,
-- salvo que se cambie @forzar a 1 de forma consciente (respaldar antes
-- con 00_respaldo.sql). Idempotente y atomico.
-- ============================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @forzar BIT = 0;      -- <== cambiar a 1 SOLO si se acepta perder los datos

IF DB_NAME() <> N'formularios_db'
BEGIN
    RAISERROR('Conectarse a formularios_db antes de ejecutar el rollback.', 16, 1);
    RETURN;
END

BEGIN TRY
BEGIN TRANSACTION;

DECLARE @filas BIGINT;
SELECT @filas = ISNULL(SUM(p.rows), 0)
FROM sys.partitions p JOIN sys.tables t ON t.object_id = p.object_id
WHERE p.index_id IN (0, 1)
  AND t.schema_id = SCHEMA_ID(N'dbo')
  AND t.name IN ('ins_insumos','ins_stock_base','ins_conciliaciones','ins_capturas','ins_salidas','ins_historial');

IF @filas > 0 AND @forzar = 0
    RAISERROR('Las tablas ins_ contienen datos. Respaldar y poner @forzar = 1 para continuar.', 16, 1);

-- Orden inverso a las dependencias (el trigger cae junto con ins_salidas)
IF OBJECT_ID(N'dbo.ins_v_stock_preliminar', N'V') IS NOT NULL DROP VIEW dbo.ins_v_stock_preliminar;
IF OBJECT_ID(N'dbo.ins_historial', N'U') IS NOT NULL          DROP TABLE dbo.ins_historial;
IF OBJECT_ID(N'dbo.ins_salidas', N'U') IS NOT NULL            DROP TABLE dbo.ins_salidas;
IF OBJECT_ID(N'dbo.ins_capturas', N'U') IS NOT NULL           DROP TABLE dbo.ins_capturas;
IF OBJECT_ID(N'dbo.ins_conciliaciones', N'U') IS NOT NULL     DROP TABLE dbo.ins_conciliaciones;
IF OBJECT_ID(N'dbo.ins_stock_base', N'U') IS NOT NULL         DROP TABLE dbo.ins_stock_base;
IF OBJECT_ID(N'dbo.ins_insumos', N'U') IS NOT NULL            DROP TABLE dbo.ins_insumos;

COMMIT TRANSACTION;
PRINT 'Rollback completado.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    DECLARE @err NVARCHAR(2048) = N'Rollback NO realizado: ' + ERROR_MESSAGE();
    RAISERROR(@err, 16, 1);
END CATCH
