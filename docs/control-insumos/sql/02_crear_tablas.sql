-- ============================================================
-- Control de Insumos - 02 CREACION DE TABLAS (v2)
-- ============================================================
-- Servidor: SAP_NEW (192.168.1.230)   Base: formularios_db
-- Ejecutar DESPUES de 00_respaldo.sql y 01_validacion_previa.sql.
--
-- * Solo CREA objetos nuevos con prefijo ins_. No modifica ni lee tablas
--   existentes (el folio se calcula a partir del id).
-- * ATOMICO: un solo lote con transaccion; si algo falla no queda nada.
-- * IDEMPOTENTE: lo que ya existe se omite (no altera estructuras existentes).
-- * Compatibilidad >= 100. Texto ASCII.
-- * No otorga permisos: los GRANT a formularios_api_sql van en un paso aparte.
--
-- MODELO DE STOCK (por empresa + insumo + bodega)
--   preliminar = foto base vigente (stock SAP)
--              + ajustes manuales de esa foto
--              - salidas REGISTRADAS que ninguna foto ha absorbido
--   Una salida SOLO se absorbe si alguien la marco como contabilizada en SAP
--   y la incluyo al adoptar una foto nueva. Las pendientes nunca desaparecen.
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
    RAISERROR('Conectarse a formularios_db antes de ejecutar este script. No se creo nada.', 16, 1);
    RETURN;
END

BEGIN TRY
BEGIN TRANSACTION;

-- ---------- 1. ins_insumos: catalogo curado ----------
IF OBJECT_ID(N'dbo.ins_insumos', N'U') IS NULL
    CREATE TABLE dbo.ins_insumos (
        id               INT IDENTITY(1,1) NOT NULL,
        empresa          VARCHAR(10)    NOT NULL,                 -- FARET / INNPACK
        item_code        NVARCHAR(50)   NOT NULL,                 -- OITM.ItemCode
        descripcion      NVARCHAR(200)  NOT NULL,                 -- copia de OITM.ItemName
        grupo_tipo       VARCHAR(15)    NOT NULL,                 -- filtro comun a ambas empresas
        grupo_codigo     INT            NULL,                     -- OITM.ItmsGrpCod (distinto por empresa)
        grupo_nombre     NVARCHAR(100)  NULL,
        familia          NVARCHAR(100)  NULL,                     -- etiqueta propia: Adhesivos, Tintas, ...
        unidad           NVARCHAR(20)   NULL,                     -- OITM.InvntryUom tal como viene
        activo           BIT            NOT NULL CONSTRAINT DF_ins_insumos_activo DEFAULT (1),
        creado_por       NVARCHAR(200)  NOT NULL,
        creado_en        DATETIME2      NOT NULL CONSTRAINT DF_ins_insumos_creado DEFAULT (GETDATE()),
        actualizado_por  NVARCHAR(200)  NULL,
        actualizado_en   DATETIME2      NULL,
        CONSTRAINT PK_ins_insumos PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_ins_insumos_empresa_item UNIQUE (empresa, item_code),
        CONSTRAINT UQ_ins_insumos_id_empresa UNIQUE (id, empresa),          -- destino de FK compuestas
        CONSTRAINT CK_ins_insumos_empresa CHECK (empresa IN ('FARET', 'INNPACK')),
        CONSTRAINT CK_ins_insumos_grupo CHECK (grupo_tipo IN ('INSUMOS', 'SEMIELABORADOS', 'TERMINADOS', 'PAPELES', 'OTRO'))
    );

-- ---------- 2. ins_stock_base: fotos de stock SAP y ajustes manuales (solo se insertan) ----------
-- INICIAL / CONCILIACION: foto (base_id NULL). Una sola vigente por empresa+insumo+bodega.
-- AJUSTE: delta con signo sobre una foto (base_id). Al adoptar otra foto, sus ajustes dejan de contar.
IF OBJECT_ID(N'dbo.ins_stock_base', N'U') IS NULL
    CREATE TABLE dbo.ins_stock_base (
        id               INT IDENTITY(1,1) NOT NULL,
        clave_envio      UNIQUEIDENTIFIER NOT NULL,               -- evita doble ajuste por doble clic
        empresa          VARCHAR(10)    NOT NULL,
        insumo_id        INT            NOT NULL,
        bodega           NVARCHAR(8)    NOT NULL,                 -- OWHS.WhsCode
        tipo             VARCHAR(15)    NOT NULL,                 -- INICIAL / CONCILIACION / AJUSTE
        cantidad         DECIMAL(19,6)  NOT NULL,
        base_id          INT            NULL,                     -- solo en AJUSTE
        vigente          BIT            NOT NULL,
        motivo           NVARCHAR(500)  NULL,
        creado_por       NVARCHAR(200)  NOT NULL,
        creado_en        DATETIME2      NOT NULL CONSTRAINT DF_ins_stock_base_creado DEFAULT (GETDATE()),
        CONSTRAINT PK_ins_stock_base PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_ins_stock_base_clave UNIQUE (clave_envio),
        CONSTRAINT UQ_ins_stock_base_llave UNIQUE (id, empresa, insumo_id, bodega),
        CONSTRAINT FK_ins_stock_base_insumo FOREIGN KEY (insumo_id, empresa) REFERENCES dbo.ins_insumos (id, empresa),
        CONSTRAINT FK_ins_stock_base_base FOREIGN KEY (base_id, empresa, insumo_id, bodega) REFERENCES dbo.ins_stock_base (id, empresa, insumo_id, bodega),
        CONSTRAINT CK_ins_stock_base_bodega CHECK (LEN(bodega) > 0),
        CONSTRAINT CK_ins_stock_base_tipo CHECK (
               (tipo IN ('INICIAL', 'CONCILIACION') AND base_id IS NULL AND cantidad >= 0)
            OR (tipo = 'AJUSTE' AND base_id IS NOT NULL AND cantidad <> 0 AND vigente = 0
                AND motivo IS NOT NULL AND LEN(motivo) > 0))
    );

-- ---------- 3. ins_conciliaciones ----------
IF OBJECT_ID(N'dbo.ins_conciliaciones', N'U') IS NULL
    CREATE TABLE dbo.ins_conciliaciones (
        id                    INT IDENTITY(1,1) NOT NULL,
        clave_envio           UNIQUEIDENTIFIER NOT NULL,
        empresa               VARCHAR(10)    NOT NULL,
        insumo_id             INT            NOT NULL,
        bodega                NVARCHAR(8)    NOT NULL,
        stock_sap             DECIMAL(19,6)  NOT NULL,
        stock_preliminar      DECIMAL(19,6)  NULL,                -- NULL si aun no habia foto base
        salidas_pendientes    DECIMAL(19,6)  NOT NULL,            -- registradas y NO contabilizadas en SAP
        diferencia            AS (stock_sap - salidas_pendientes - stock_preliminar) PERSISTED,
        stock_base_nueva_id   INT            NULL,                -- si se adopto el stock SAP
        observacion           NVARCHAR(500)  NULL,
        creado_por            NVARCHAR(200)  NOT NULL,
        creado_en             DATETIME2      NOT NULL CONSTRAINT DF_ins_conciliaciones_creado DEFAULT (GETDATE()),
        CONSTRAINT PK_ins_conciliaciones PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_ins_conciliaciones_clave UNIQUE (clave_envio),
        CONSTRAINT UQ_ins_conciliaciones_llave UNIQUE (id, empresa, insumo_id, bodega),
        CONSTRAINT FK_ins_conciliaciones_insumo FOREIGN KEY (insumo_id, empresa) REFERENCES dbo.ins_insumos (id, empresa),
        CONSTRAINT FK_ins_conciliaciones_base FOREIGN KEY (stock_base_nueva_id, empresa, insumo_id, bodega) REFERENCES dbo.ins_stock_base (id, empresa, insumo_id, bodega)
    );

-- ---------- 4. ins_capturas: formulario publico (NO afecta stock) ----------
IF OBJECT_ID(N'dbo.ins_capturas', N'U') IS NULL
    CREATE TABLE dbo.ins_capturas (
        id               INT IDENTITY(1,1) NOT NULL,
        clave_envio      UNIQUEIDENTIFIER NOT NULL,
        empresa          VARCHAR(10)    NOT NULL,
        insumo_id        INT            NOT NULL,
        cantidad         DECIMAL(19,6)  NOT NULL,
        operador         NVARCHAR(100)  NOT NULL,                 -- texto libre, NO es identidad verificada
        observacion      NVARCHAR(300)  NULL,
        estado           VARCHAR(15)    NOT NULL CONSTRAINT DF_ins_capturas_estado DEFAULT ('PENDIENTE'),
        motivo_rechazo   NVARCHAR(300)  NULL,
        revisado_por     NVARCHAR(200)  NULL,
        revisado_en      DATETIME2      NULL,
        ip_origen        VARCHAR(45)    NULL,
        creado_en        DATETIME2      NOT NULL CONSTRAINT DF_ins_capturas_creado DEFAULT (GETDATE()),
        CONSTRAINT PK_ins_capturas PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_ins_capturas_clave UNIQUE (clave_envio),
        CONSTRAINT UQ_ins_capturas_llave UNIQUE (id, empresa, insumo_id),
        CONSTRAINT FK_ins_capturas_insumo FOREIGN KEY (insumo_id, empresa) REFERENCES dbo.ins_insumos (id, empresa),
        CONSTRAINT CK_ins_capturas_cantidad CHECK (cantidad > 0),
        CONSTRAINT CK_ins_capturas_estado CHECK (
               (estado = 'PENDIENTE' AND revisado_por IS NULL AND revisado_en IS NULL)
            OR (estado = 'APROBADA'  AND revisado_por IS NOT NULL AND revisado_en IS NOT NULL)
            OR (estado = 'RECHAZADA' AND revisado_por IS NOT NULL AND revisado_en IS NOT NULL AND motivo_rechazo IS NOT NULL))
    );

-- ---------- 5. ins_salidas ----------
IF OBJECT_ID(N'dbo.ins_salidas', N'U') IS NULL
    CREATE TABLE dbo.ins_salidas (
        id                  INT IDENTITY(1,1) NOT NULL,
        folio               AS ('IS-' + CASE WHEN id < 1000000 THEN RIGHT('000000' + CONVERT(VARCHAR(10), id), 6)
                                             ELSE CONVERT(VARCHAR(10), id) END) PERSISTED,
        clave_envio         UNIQUEIDENTIFIER NOT NULL,
        empresa             VARCHAR(10)    NOT NULL,
        insumo_id           INT            NOT NULL,
        bodega              NVARCHAR(8)    NOT NULL,
        cantidad            DECIMAL(19,6)  NOT NULL,
        fecha_salida        DATE           NOT NULL,
        operador            NVARCHAR(100)  NULL,
        observacion         NVARCHAR(500)  NULL,
        captura_id          INT            NULL,                  -- captura aprobada que la origino
        estado              VARCHAR(12)    NOT NULL CONSTRAINT DF_ins_salidas_estado DEFAULT ('REGISTRADA'),
        motivo_anulacion    NVARCHAR(500)  NULL,
        anulado_por         NVARCHAR(200)  NULL,
        anulado_en          DATETIME2      NULL,
        contabilizada_sap   BIT            NOT NULL CONSTRAINT DF_ins_salidas_contab DEFAULT (0),
        contabilizada_por   NVARCHAR(200)  NULL,
        contabilizada_en    DATETIME2      NULL,
        referencia_sap      NVARCHAR(50)   NULL,                  -- numero de documento SAP, informativo
        absorbida_base_id   INT            NULL,                  -- foto que ya la incluye
        conciliacion_id     INT            NULL,
        creado_por          NVARCHAR(200)  NOT NULL,
        creado_en           DATETIME2      NOT NULL CONSTRAINT DF_ins_salidas_creado DEFAULT (GETDATE()),
        actualizado_por     NVARCHAR(200)  NULL,
        actualizado_en      DATETIME2      NULL,
        version_fila        ROWVERSION     NOT NULL,
        CONSTRAINT PK_ins_salidas PRIMARY KEY CLUSTERED (id),
        CONSTRAINT UQ_ins_salidas_clave UNIQUE (clave_envio),
        CONSTRAINT FK_ins_salidas_insumo FOREIGN KEY (insumo_id, empresa) REFERENCES dbo.ins_insumos (id, empresa),
        CONSTRAINT FK_ins_salidas_captura FOREIGN KEY (captura_id, empresa, insumo_id) REFERENCES dbo.ins_capturas (id, empresa, insumo_id),
        CONSTRAINT FK_ins_salidas_base FOREIGN KEY (absorbida_base_id, empresa, insumo_id, bodega) REFERENCES dbo.ins_stock_base (id, empresa, insumo_id, bodega),
        CONSTRAINT FK_ins_salidas_conciliacion FOREIGN KEY (conciliacion_id, empresa, insumo_id, bodega) REFERENCES dbo.ins_conciliaciones (id, empresa, insumo_id, bodega),
        CONSTRAINT CK_ins_salidas_bodega CHECK (LEN(bodega) > 0),
        CONSTRAINT CK_ins_salidas_cantidad CHECK (cantidad > 0),
        CONSTRAINT CK_ins_salidas_estado CHECK (
               (estado = 'REGISTRADA' AND anulado_por IS NULL AND anulado_en IS NULL)
            OR (estado = 'ANULADA' AND anulado_por IS NOT NULL AND anulado_en IS NOT NULL AND motivo_anulacion IS NOT NULL)),
        CONSTRAINT CK_ins_salidas_contab CHECK (
               contabilizada_sap = 0 OR (contabilizada_por IS NOT NULL AND contabilizada_en IS NOT NULL)),
        -- Solo una salida registrada Y contabilizada en SAP puede quedar absorbida.
        CONSTRAINT CK_ins_salidas_absorbida CHECK (
               absorbida_base_id IS NULL OR (contabilizada_sap = 1 AND estado = 'REGISTRADA' AND conciliacion_id IS NOT NULL))
    );

-- ---------- 6. ins_historial ----------
IF OBJECT_ID(N'dbo.ins_historial', N'U') IS NULL
    CREATE TABLE dbo.ins_historial (
        id           BIGINT IDENTITY(1,1) NOT NULL,
        entidad      VARCHAR(20)    NOT NULL,
        entidad_id   INT            NOT NULL,
        empresa      VARCHAR(10)    NOT NULL,
        accion       VARCHAR(20)    NOT NULL,
        usuario      NVARCHAR(200)  NULL,                         -- NULL solo en capturas publicas
        detalle      NVARCHAR(MAX)  NULL,                         -- JSON antes/despues
        creado_en    DATETIME2      NOT NULL CONSTRAINT DF_ins_historial_creado DEFAULT (GETDATE()),
        CONSTRAINT PK_ins_historial PRIMARY KEY CLUSTERED (id),
        CONSTRAINT CK_ins_historial_entidad CHECK (entidad IN ('INSUMO', 'CAPTURA', 'SALIDA', 'BASE', 'CONCILIACION')),
        CONSTRAINT CK_ins_historial_empresa CHECK (empresa IN ('FARET', 'INNPACK'))
    );

-- ---------- Indices ----------
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ins_stock_base_vigente' AND object_id = OBJECT_ID(N'dbo.ins_stock_base'))
    CREATE UNIQUE INDEX UX_ins_stock_base_vigente ON dbo.ins_stock_base (empresa, insumo_id, bodega) WHERE vigente = 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_stock_base_ajustes' AND object_id = OBJECT_ID(N'dbo.ins_stock_base'))
    CREATE INDEX IX_ins_stock_base_ajustes ON dbo.ins_stock_base (base_id) INCLUDE (cantidad);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ins_salidas_captura' AND object_id = OBJECT_ID(N'dbo.ins_salidas'))
    CREATE UNIQUE INDEX UX_ins_salidas_captura ON dbo.ins_salidas (captura_id) WHERE captura_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_salidas_saldo' AND object_id = OBJECT_ID(N'dbo.ins_salidas'))
    CREATE INDEX IX_ins_salidas_saldo ON dbo.ins_salidas (empresa, insumo_id, bodega, estado, absorbida_base_id) INCLUDE (cantidad, contabilizada_sap);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_salidas_fecha' AND object_id = OBJECT_ID(N'dbo.ins_salidas'))
    CREATE INDEX IX_ins_salidas_fecha ON dbo.ins_salidas (empresa, fecha_salida);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_capturas_estado' AND object_id = OBJECT_ID(N'dbo.ins_capturas'))
    CREATE INDEX IX_ins_capturas_estado ON dbo.ins_capturas (estado, empresa, creado_en);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_capturas_ip' AND object_id = OBJECT_ID(N'dbo.ins_capturas'))
    CREATE INDEX IX_ins_capturas_ip ON dbo.ins_capturas (ip_origen, creado_en);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_conciliaciones_insumo' AND object_id = OBJECT_ID(N'dbo.ins_conciliaciones'))
    CREATE INDEX IX_ins_conciliaciones_insumo ON dbo.ins_conciliaciones (empresa, insumo_id, bodega, creado_en);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ins_historial_entidad' AND object_id = OBJECT_ID(N'dbo.ins_historial'))
    CREATE INDEX IX_ins_historial_entidad ON dbo.ins_historial (entidad, entidad_id, creado_en);

-- ---------- Trigger: una salida ya absorbida queda congelada ----------
-- (evita que editarla o anularla deje el saldo descuadrado sin que se note)
IF OBJECT_ID(N'dbo.ins_tr_salidas_absorbidas', N'TR') IS NULL
    EXEC (N'
    CREATE TRIGGER dbo.ins_tr_salidas_absorbidas ON dbo.ins_salidas AFTER UPDATE, DELETE
    AS
    BEGIN
        SET NOCOUNT ON;
        IF EXISTS (
            SELECT 1
            FROM deleted d
            LEFT JOIN inserted i ON i.id = d.id
            WHERE d.absorbida_base_id IS NOT NULL
              AND (i.id IS NULL
                   OR i.absorbida_base_id IS NULL OR i.absorbida_base_id <> d.absorbida_base_id
                   OR i.cantidad <> d.cantidad OR i.insumo_id <> d.insumo_id
                   OR i.empresa <> d.empresa OR i.bodega <> d.bodega
                   OR i.estado <> d.estado OR i.contabilizada_sap <> d.contabilizada_sap))
        BEGIN
            RAISERROR(''La salida ya fue absorbida por una conciliacion: corregir con un ajuste de stock.'', 16, 1);
            ROLLBACK TRANSACTION;
        END
    END');

-- ---------- Vista: stock preliminar por empresa + insumo + bodega ----------
IF OBJECT_ID(N'dbo.ins_v_stock_preliminar', N'V') IS NULL
    EXEC (N'
    CREATE VIEW dbo.ins_v_stock_preliminar AS
    SELECT i.empresa,
           i.id AS insumo_id,
           i.item_code,
           i.descripcion,
           i.grupo_tipo,
           i.familia,
           i.unidad,
           k.bodega,
           b.id        AS stock_base_id,
           b.cantidad  AS cantidad_base,
           b.creado_en AS base_desde,
           ISNULL(a.total, 0)         AS ajustes,
           ISNULL(s.total, 0)         AS salidas_por_descontar,
           ISNULL(s.pendientes, 0)    AS salidas_pendientes_sap,
           b.cantidad + ISNULL(a.total, 0) - ISNULL(s.total, 0) AS stock_preliminar   -- NULL sin foto base
    FROM (
        SELECT empresa, insumo_id, bodega FROM dbo.ins_stock_base WHERE vigente = 1
        UNION
        SELECT empresa, insumo_id, bodega FROM dbo.ins_salidas WHERE estado = ''REGISTRADA'' AND absorbida_base_id IS NULL
    ) k
    INNER JOIN dbo.ins_insumos i ON i.id = k.insumo_id AND i.empresa = k.empresa
    LEFT JOIN dbo.ins_stock_base b
           ON b.empresa = k.empresa AND b.insumo_id = k.insumo_id AND b.bodega = k.bodega AND b.vigente = 1
    OUTER APPLY (SELECT SUM(x.cantidad) AS total FROM dbo.ins_stock_base x WHERE x.base_id = b.id) a
    OUTER APPLY (
        SELECT SUM(y.cantidad) AS total,
               SUM(CASE WHEN y.contabilizada_sap = 0 THEN y.cantidad ELSE 0 END) AS pendientes
        FROM dbo.ins_salidas y
        WHERE y.empresa = k.empresa AND y.insumo_id = k.insumo_id AND y.bodega = k.bodega
          AND y.estado = ''REGISTRADA'' AND y.absorbida_base_id IS NULL
    ) s');

COMMIT TRANSACTION;
PRINT 'Control de Insumos: estructura ins_ lista. Ejecutar 03_verificacion.sql.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    DECLARE @err NVARCHAR(2048) = N'Creacion REVERTIDA, no quedo nada a medias. Linea '
        + CONVERT(NVARCHAR(10), ERROR_LINE()) + N': ' + ERROR_MESSAGE();
    RAISERROR(@err, 16, 1);
END CATCH
