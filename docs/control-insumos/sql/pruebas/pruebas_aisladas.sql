-- ============================================================
-- Control de Insumos - PRUEBAS FUNCIONALES (SOLO entorno aislado)
-- ============================================================
-- Inserta datos de prueba: se niega a ejecutar fuera de LocalDB.
-- Requiere 02_crear_tablas.sql ejecutado sobre una formularios_db vacia.
-- ============================================================

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;

IF ISNULL(CONVERT(INT, SERVERPROPERTY('IsLocalDB')), 0) <> 1
BEGIN
    RAISERROR('Estas pruebas solo se ejecutan en LocalDB. Abortado.', 16, 1);
    RETURN;
END

CREATE TABLE #r (n INT IDENTITY, prueba NVARCHAR(200), ok BIT, detalle NVARCHAR(400));

DECLARE @g UNIQUEIDENTIFIER = NEWID(), @f INT, @i INT, @b1 INT, @b2 INT, @bn INT, @s1 INT, @s2 INT, @s3 INT, @c INT, @cap INT;

INSERT dbo.ins_insumos (empresa, item_code, descripcion, grupo_tipo, familia, unidad, creado_por)
VALUES ('FARET', N'T-001', N'Adhesivo prueba', 'INSUMOS', N'Adhesivos', N'KG', N't');
SET @f = SCOPE_IDENTITY();
INSERT dbo.ins_insumos (empresa, item_code, descripcion, grupo_tipo, familia, unidad, creado_por)
VALUES ('INNPACK', N'T-001', N'Mismo codigo otra empresa', 'PAPELES', NULL, N'KG', N't');
SET @i = SCOPE_IDENTITY();
INSERT #r VALUES (N'Mismo item_code en dos empresas', 1, NULL);

INSERT dbo.ins_stock_base (clave_envio, empresa, insumo_id, bodega, tipo, cantidad, vigente, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 'INICIAL', 100, 1, N't');
SET @b1 = SCOPE_IDENTITY();
INSERT dbo.ins_stock_base (clave_envio, empresa, insumo_id, bodega, tipo, cantidad, vigente, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B07', 'INICIAL', 50, 1, N't');
SET @b2 = SCOPE_IDENTITY();

INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, creado_por)
VALUES (@g, 'FARET', @f, N'B11', 10, GETDATE(), N't');
SET @s1 = SCOPE_IDENTITY();
INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 5, GETDATE(), N't');
SET @s2 = SCOPE_IDENTITY();

INSERT #r SELECT N'Saldo por bodega: B11 = 85, B07 = 50',
  CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 85
        AND (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B07') = 50 THEN 1 ELSE 0 END, NULL;
INSERT #r SELECT N'Folio IS-000001', CASE WHEN (SELECT folio FROM dbo.ins_salidas WHERE id=@s1) = 'IS-000001' THEN 1 ELSE 0 END, NULL;

UPDATE dbo.ins_salidas SET cantidad = 20 WHERE id = @s1;
INSERT #r SELECT N'Editar salida recalcula (75)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 75 THEN 1 ELSE 0 END, NULL;

UPDATE dbo.ins_salidas SET estado='ANULADA', anulado_por=N't', anulado_en=GETDATE(), motivo_anulacion=N'x' WHERE id=@s2;
INSERT #r SELECT N'Anular salida recalcula (80)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 80 THEN 1 ELSE 0 END, NULL;

INSERT dbo.ins_stock_base (clave_envio, empresa, insumo_id, bodega, tipo, cantidad, base_id, vigente, motivo, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 'AJUSTE', -3, @b1, 0, N'conteo', N't');
INSERT #r SELECT N'Ajuste manual auditado (77)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 77 THEN 1 ELSE 0 END, NULL;

-- Conciliacion: s1 (20) contabilizada en SAP, s3 (7) pendiente. SAP informa 80.
INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 7, GETDATE(), N't');
SET @s3 = SCOPE_IDENTITY();
UPDATE dbo.ins_salidas SET contabilizada_sap=1, contabilizada_por=N't', contabilizada_en=GETDATE() WHERE id=@s1;
INSERT #r SELECT N'Marcar contabilizada no cambia el saldo (70)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 70 THEN 1 ELSE 0 END, NULL;

BEGIN TRANSACTION;
UPDATE dbo.ins_stock_base SET vigente = 0 WHERE id = @b1;
INSERT dbo.ins_stock_base (clave_envio, empresa, insumo_id, bodega, tipo, cantidad, vigente, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 'CONCILIACION', 80, 1, N't');
SET @bn = SCOPE_IDENTITY();
INSERT dbo.ins_conciliaciones (clave_envio, empresa, insumo_id, bodega, stock_sap, stock_preliminar, salidas_pendientes, stock_base_nueva_id, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 80, 70, 7, @bn, N't');
SET @c = SCOPE_IDENTITY();
UPDATE dbo.ins_salidas SET absorbida_base_id=@bn, conciliacion_id=@c WHERE id=@s1;
COMMIT;

INSERT #r SELECT N'Tras conciliar: 80 - 7 pendiente = 73 (sin doble descuento)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 73 THEN 1 ELSE 0 END, NULL;
INSERT #r SELECT N'Pendiente de SAP sigue visible', CASE WHEN (SELECT salidas_pendientes_sap FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 7 THEN 1 ELSE 0 END, NULL;
INSERT #r SELECT N'Diferencia = 80 - 7 - 70 = 3', CASE WHEN (SELECT diferencia FROM dbo.ins_conciliaciones WHERE id=@c) = 3 THEN 1 ELSE 0 END, NULL;

INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, creado_por)
VALUES (NEWID(), 'INNPACK', @i, N'11', 4, GETDATE(), N't');
INSERT #r SELECT N'Salida sin foto base se ve con saldo NULL', CASE WHEN EXISTS (SELECT 1 FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@i AND stock_preliminar IS NULL AND salidas_por_descontar=4) THEN 1 ELSE 0 END, NULL;

-- Captura y aprobacion
INSERT dbo.ins_capturas (clave_envio, empresa, insumo_id, cantidad, operador) VALUES (NEWID(), 'FARET', @f, 2, N'op');
SET @cap = SCOPE_IDENTITY();
INSERT #r SELECT N'Captura no descuenta (73)', CASE WHEN (SELECT stock_preliminar FROM dbo.ins_v_stock_preliminar WHERE insumo_id=@f AND bodega=N'B11') = 73 THEN 1 ELSE 0 END, NULL;
UPDATE dbo.ins_capturas SET estado='APROBADA', revisado_por=N't', revisado_en=GETDATE() WHERE id=@cap;
INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, captura_id, creado_por)
VALUES (NEWID(), 'FARET', @f, N'B11', 2, GETDATE(), @cap, N't');

-- ---------- Casos que DEBEN fallar ----------
DECLARE @casos TABLE (n INT IDENTITY, nombre NVARCHAR(200), consulta NVARCHAR(MAX));
DECLARE @F_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @f), @I_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @i),
        @S1_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @s1), @S3_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @s3),
        @CAP_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @cap), @C_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @c),
        @BN_ NVARCHAR(12) = CONVERT(NVARCHAR(12), @bn), @G_ NVARCHAR(40) = CONVERT(NVARCHAR(40), @g);
DECLARE @ins NVARCHAR(300) = N'INSERT dbo.ins_salidas (clave_envio, empresa, insumo_id, bodega, cantidad, fecha_salida, creado_por';

INSERT @casos VALUES
 (N'Salida duplicada (misma clave_envio)', @ins + N') VALUES (''' + @G_ + N''',''FARET'',' + @F_ + N',N''B11'',1,GETDATE(),N''t'')'),
 (N'Captura aprobada dos veces', @ins + N',captura_id) VALUES (NEWID(),''FARET'',' + @F_ + N',N''B11'',2,GETDATE(),N''t'',' + @CAP_ + N')'),
 (N'Salida FARET con insumo INNPACK', @ins + N') VALUES (NEWID(),''FARET'',' + @I_ + N',N''B11'',1,GETDATE(),N''t'')'),
 (N'Cantidad cero', @ins + N') VALUES (NEWID(),''FARET'',' + @F_ + N',N''B11'',0,GETDATE(),N''t'')'),
 (N'Bodega vacia', @ins + N') VALUES (NEWID(),''FARET'',' + @F_ + N',N'''',1,GETDATE(),N''t'')'),
 (N'Dos fotos vigentes en la misma bodega', N'INSERT dbo.ins_stock_base (clave_envio,empresa,insumo_id,bodega,tipo,cantidad,vigente,creado_por) VALUES (NEWID(),''FARET'',' + @F_ + N',N''B11'',''INICIAL'',1,1,N''t'')'),
 (N'Ajuste sin motivo', N'INSERT dbo.ins_stock_base (clave_envio,empresa,insumo_id,bodega,tipo,cantidad,base_id,vigente,creado_por) VALUES (NEWID(),''FARET'',' + @F_ + N',N''B11'',''AJUSTE'',1,' + @BN_ + N',0,N''t'')'),
 (N'Ajuste sobre foto de otra bodega', N'INSERT dbo.ins_stock_base (clave_envio,empresa,insumo_id,bodega,tipo,cantidad,base_id,vigente,motivo,creado_por) VALUES (NEWID(),''FARET'',' + @F_ + N',N''B07'',''AJUSTE'',1,' + @BN_ + N',0,N''m'',N''t'')'),
 (N'Anular sin motivo', N'UPDATE dbo.ins_salidas SET estado=''ANULADA'', anulado_por=N''t'', anulado_en=GETDATE() WHERE id=' + @S3_),
 (N'Absorber una salida NO contabilizada', N'UPDATE dbo.ins_salidas SET absorbida_base_id=' + @BN_ + N', conciliacion_id=' + @C_ + N' WHERE id=' + @S3_),
 (N'Editar salida absorbida', N'UPDATE dbo.ins_salidas SET cantidad=99 WHERE id=' + @S1_),
 (N'Anular salida absorbida', N'UPDATE dbo.ins_salidas SET estado=''ANULADA'', anulado_por=N''t'', anulado_en=GETDATE(), motivo_anulacion=N''x'' WHERE id=' + @S1_),
 (N'Des-absorber salida', N'UPDATE dbo.ins_salidas SET absorbida_base_id=NULL WHERE id=' + @S1_),
 (N'Borrar salida absorbida', N'DELETE dbo.ins_salidas WHERE id=' + @S1_),
 (N'Borrar insumo con movimientos', N'DELETE dbo.ins_insumos WHERE id=' + @F_),
 (N'Aprobada sin revisor', N'INSERT dbo.ins_capturas (clave_envio,empresa,insumo_id,cantidad,operador,estado) VALUES (NEWID(),''FARET'',' + @F_ + N',1,N''o'',''APROBADA'')'),
 (N'Empresa no permitida', N'INSERT dbo.ins_insumos (empresa,item_code,descripcion,grupo_tipo,creado_por) VALUES (''LENIAN'',N''X'',N''X'',''INSUMOS'',N''t'')'),
 (N'Grupo no permitido', N'INSERT dbo.ins_insumos (empresa,item_code,descripcion,grupo_tipo,creado_por) VALUES (''FARET'',N''X'',N''X'',''ZZ'',N''t'')');

DECLARE @n INT = 1, @max INT = (SELECT MAX(n) FROM @casos), @q NVARCHAR(MAX), @nom NVARCHAR(200);
WHILE @n <= @max
BEGIN
    SELECT @q = consulta, @nom = nombre FROM @casos WHERE n = @n;
    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sp_executesql @q;
        IF @@TRANCOUNT > 0 ROLLBACK;
        INSERT #r VALUES (N'Rechaza: ' + @nom, 0, N'se acepto');
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        INSERT #r VALUES (N'Rechaza: ' + @nom, CASE WHEN ERROR_NUMBER() IN (547, 2601, 2627, 50000) THEN 1 ELSE 0 END,
                          CONVERT(NVARCHAR(10), ERROR_NUMBER()) + N' ' + LEFT(ERROR_MESSAGE(), 200));
    END CATCH
    SET @n += 1;
END

SELECT n, prueba, CASE ok WHEN 1 THEN 'OK' ELSE 'FALLA' END AS resultado, CASE ok WHEN 1 THEN NULL ELSE detalle END AS detalle FROM #r ORDER BY n;
SELECT COUNT(*) AS total, SUM(CASE WHEN ok = 1 THEN 1 ELSE 0 END) AS aprobadas, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS fallidas FROM #r;
