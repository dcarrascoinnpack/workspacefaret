-- ============================================================
-- Control de Insumos - 00 RESPALDO PREVIO de formularios_db
-- ============================================================
-- Ejecutar en SAP_NEW. COPY_ONLY: no altera la cadena de respaldos vigente.
-- El archivo queda en la carpeta de respaldos por defecto de la instancia.
-- ============================================================

SET NOCOUNT ON;

DECLARE @carpeta_manual NVARCHAR(400) = NULL;   -- opcional, ej. N'D:\Respaldos' (debe poder escribir el servicio SQL)
DECLARE @carpeta NVARCHAR(400) = ISNULL(@carpeta_manual, CONVERT(NVARCHAR(400), SERVERPROPERTY('InstanceDefaultBackupPath')));
IF @carpeta IS NULL
BEGIN
    RAISERROR('La instancia no informa carpeta de respaldo por defecto: indicar @carpeta_manual.', 16, 1);
    RETURN;
END
IF RIGHT(@carpeta, 1) <> N'\' SET @carpeta += N'\';

DECLARE @archivo NVARCHAR(500) = @carpeta + N'formularios_db_antes_ins_'
    + REPLACE(REPLACE(REPLACE(CONVERT(NVARCHAR(19), GETDATE(), 120), N'-', N''), N':', N''), N' ', N'_') + N'.bak';

BACKUP DATABASE formularios_db TO DISK = @archivo WITH COPY_ONLY, CHECKSUM, INIT;
IF @@ERROR <> 0 RETURN;

RESTORE VERIFYONLY FROM DISK = @archivo WITH CHECKSUM;
IF @@ERROR <> 0 RETURN;

PRINT 'Respaldo verificado: ' + @archivo;
