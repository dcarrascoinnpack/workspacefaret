-- ============================================================
-- Control de Insumos - 05 PERMISOS MINIMOS para formularios_api_sql
-- ============================================================
-- Base: formularios_db. Ejecutar DESPUES de 03 (VERIFICACION APROBADA).
-- Solo afecta objetos ins_*. No toca permisos de otras tablas ni roles.
--
-- La API necesita: SELECT, INSERT, UPDATE en las 6 tablas ins_* y SELECT en la vista.
-- Nunca borra filas: se DENIEGA DELETE en las tablas ins_* (el historial y los
-- consumos son auditables; las correcciones se hacen con anulaciones y ajustes).
--
-- Si formularios_api_sql ya es miembro de db_datareader/db_datawriter, los GRANT son
-- redundantes pero inofensivos; el DENY DELETE si aplica (DENY prevalece sobre el rol).
-- Si es db_owner, el DENY no tiene efecto: el script lo informa, no cambia roles.
-- Idempotente: se puede ejecutar mas de una vez.
-- ============================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @usuario SYSNAME = N'formularios_api_sql';

IF DB_NAME() <> N'formularios_db'
BEGIN
    RAISERROR('ERROR: ejecutar en formularios_db.', 16, 1);
    RETURN;
END;

IF DATABASE_PRINCIPAL_ID(@usuario) IS NULL
BEGIN
    RAISERROR('ERROR: no existe el usuario de base formularios_api_sql. Revisar con TI el nombre real del usuario de la API.', 16, 1);
    RETURN;
END;

IF OBJECT_ID(N'dbo.ins_historial', N'U') IS NULL OR OBJECT_ID(N'dbo.ins_v_stock_preliminar', N'V') IS NULL
BEGIN
    RAISERROR('ERROR: faltan objetos ins_. Ejecutar antes 02 y 03.', 16, 1);
    RETURN;
END;

BEGIN TRANSACTION;

GRANT SELECT, INSERT, UPDATE ON dbo.ins_insumos        TO formularios_api_sql;
GRANT SELECT, INSERT, UPDATE ON dbo.ins_stock_base     TO formularios_api_sql;
GRANT SELECT, INSERT, UPDATE ON dbo.ins_conciliaciones TO formularios_api_sql;
GRANT SELECT, INSERT, UPDATE ON dbo.ins_capturas       TO formularios_api_sql;
GRANT SELECT, INSERT, UPDATE ON dbo.ins_salidas        TO formularios_api_sql;
GRANT SELECT, INSERT         ON dbo.ins_historial      TO formularios_api_sql;
GRANT SELECT                 ON dbo.ins_v_stock_preliminar TO formularios_api_sql;

DENY DELETE ON dbo.ins_insumos        TO formularios_api_sql;
DENY DELETE ON dbo.ins_stock_base     TO formularios_api_sql;
DENY DELETE ON dbo.ins_conciliaciones TO formularios_api_sql;
DENY DELETE ON dbo.ins_capturas       TO formularios_api_sql;
DENY DELETE ON dbo.ins_salidas        TO formularios_api_sql;
DENY DELETE, UPDATE ON dbo.ins_historial TO formularios_api_sql;

COMMIT;

-- ---------- Comprobacion ----------
SELECT o.name AS objeto, p.permission_name AS permiso, p.state_desc AS estado
FROM sys.database_permissions p
JOIN sys.objects o ON o.object_id = p.major_id
WHERE p.grantee_principal_id = DATABASE_PRINCIPAL_ID(@usuario) AND o.name LIKE N'ins[_]%'
ORDER BY o.name, p.permission_name;

SELECT r.name AS rol_de_formularios_api,
       CASE WHEN r.name = N'db_owner' THEN 'AVISO: db_owner ignora el DENY DELETE (informar a TI)' ELSE 'OK' END AS nota
FROM sys.database_role_members m
JOIN sys.database_principals r ON r.principal_id = m.role_principal_id
WHERE m.member_principal_id = DATABASE_PRINCIPAL_ID(@usuario);

PRINT 'PERMISOS APLICADOS (revisar que no haya AVISO arriba).';
