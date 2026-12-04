/* Trazabilidad Central - Fase 2: tabla unica dbo.tc_nv en formularios_db (SQL Server 2016, compatibilidad 130).
   Una fila por NV: la ultima lectura de apisapfaret (ficha + despacho) ya armada, en JSON. Es una copia de lectura
   para el tablero; SAP sigue siendo la fuente oficial. Idempotente: se puede ejecutar mas de una vez.
   Lo ejecuta TI, manualmente, en una ventana acordada. No borra ni modifica ninguna otra tabla. */
SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.tc_nv', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.tc_nv (
        empresa                 varchar(10)    NOT NULL,
        doc_entry               int            NOT NULL,
        doc_num                 int            NOT NULL,
        fecha_actualizacion_sap varchar(30)    NULL,      -- FechaActualizacion de la bandeja: detecta cambios sin releer
        datos                   nvarchar(max)  NOT NULL,  -- NV armada (cabecera, lineas, totales), JSON
        hash                    varbinary(32)  NOT NULL,  -- SHA-256 de datos: una relectura igual no reescribe datos
        leido_en                datetime2(0)   NOT NULL,  -- ultima lectura en SAP (hora local de la API)
        cambiado_en             datetime2(0)   NOT NULL,  -- ultima vez que los datos cambiaron
        alertas                 nvarchar(max)  NULL,      -- Fase 3: historial de diferencias detectadas (JSON, ver abajo)
        CONSTRAINT PK_tc_nv PRIMARY KEY CLUSTERED (empresa, doc_entry),
        CONSTRAINT CK_tc_nv_empresa CHECK (empresa IN ('FARET', 'INNPACK')),
        CONSTRAINT CK_tc_nv_datos CHECK (ISJSON(datos) = 1)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_tc_nv_doc_num' AND object_id = OBJECT_ID(N'dbo.tc_nv'))
    CREATE NONCLUSTERED INDEX IX_tc_nv_doc_num ON dbo.tc_nv (empresa, doc_num);

/* Fase 3: historial de diferencias de la NV, en la misma fila (sin tabla nueva). JSON:
   [{"codigo":"SOBRE_DESPACHO","gravedad":"Alta","desde":"2026-12-04 15:00","hasta":null}, ...]
   desde/hasta = cuando el modulo la detecto y cuando dejo de verla; las resueltas se guardan 90 dias.
   Lo escribe solo el refresco (mismo usuario y mismos permisos de 02). Agregar la columna no toca las filas existentes. */
IF COL_LENGTH(N'dbo.tc_nv', N'alertas') IS NULL
    ALTER TABLE dbo.tc_nv ADD alertas nvarchar(max) NULL;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_tc_nv_alertas' AND parent_object_id = OBJECT_ID(N'dbo.tc_nv'))
    EXEC (N'ALTER TABLE dbo.tc_nv ADD CONSTRAINT CK_tc_nv_alertas CHECK (alertas IS NULL OR ISJSON(alertas) = 1);');
