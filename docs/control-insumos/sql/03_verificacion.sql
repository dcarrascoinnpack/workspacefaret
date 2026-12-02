-- ============================================================
-- Control de Insumos - 03 VERIFICACION POSTERIOR (solo lectura)
-- ============================================================
-- Base: formularios_db. La ultima linea dice APROBADA o FALLIDA.
-- ============================================================

SET NOCOUNT ON;

SELECT n.nombre, CASE WHEN OBJECT_ID(N'dbo.' + n.nombre) IS NOT NULL THEN 'OK' ELSE 'FALTA' END AS estado
FROM (VALUES ('ins_insumos'), ('ins_stock_base'), ('ins_conciliaciones'), ('ins_capturas'),
             ('ins_salidas'), ('ins_historial'), ('ins_v_stock_preliminar'), ('ins_tr_salidas_absorbidas')) AS n(nombre);

DECLARE @tablas INT, @fk INT, @fk_ok INT, @ck INT, @ck_ok INT, @uq INT, @ix INT, @vista INT, @trg INT;

SELECT @tablas = COUNT(*) FROM sys.tables WHERE name IN ('ins_insumos','ins_stock_base','ins_conciliaciones','ins_capturas','ins_salidas','ins_historial');
SELECT @fk = COUNT(*), @fk_ok = SUM(CASE WHEN is_disabled = 0 AND is_not_trusted = 0 THEN 1 ELSE 0 END)
FROM sys.foreign_keys WHERE name LIKE 'FK[_]ins[_]%';
SELECT @ck = COUNT(*), @ck_ok = SUM(CASE WHEN is_disabled = 0 AND is_not_trusted = 0 THEN 1 ELSE 0 END)
FROM sys.check_constraints WHERE name LIKE 'CK[_]ins[_]%';
SELECT @uq = COUNT(*) FROM sys.key_constraints WHERE type = 'UQ' AND name LIKE 'UQ[_]ins[_]%';
SELECT @ix = COUNT(*) FROM sys.indexes WHERE name LIKE 'IX[_]ins[_]%' OR name LIKE 'UX[_]ins[_]%';
SELECT @vista = COUNT(*) FROM sys.views WHERE name = 'ins_v_stock_preliminar';
SELECT @trg = COUNT(*) FROM sys.triggers WHERE name = 'ins_tr_salidas_absorbidas' AND is_disabled = 0;

SELECT @tablas AS tablas_6, @fk AS fk_9, @fk_ok AS fk_confiables, @ck AS checks_13, @ck_ok AS checks_confiables,
       @uq AS unicas_9, @ix AS indices_9, @vista AS vista_1, @trg AS trigger_1;

IF OBJECT_ID(N'dbo.ins_v_stock_preliminar', N'V') IS NOT NULL
    EXEC (N'SELECT COUNT(*) AS filas_en_vista FROM dbo.ins_v_stock_preliminar');

-- Otros objetos creados o modificados hoy (esperado: 0 filas).
SELECT name, type_desc, create_date, modify_date FROM sys.objects
WHERE is_ms_shipped = 0 AND type IN ('U', 'V', 'P', 'TR')
  AND name NOT LIKE 'ins[_]%'
  AND (create_date >= CONVERT(date, GETDATE()) OR modify_date >= CONVERT(date, GETDATE()));

IF @tablas = 6 AND @fk = 9 AND @fk_ok = 9 AND @ck = 13 AND @ck_ok = 13 AND @uq = 9 AND @ix = 9 AND @vista = 1 AND @trg = 1
    PRINT 'VERIFICACION APROBADA';
ELSE
    RAISERROR('VERIFICACION FALLIDA: revisar los conteos.', 16, 1);
