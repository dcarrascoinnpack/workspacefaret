-- ============================================================
-- Control de Insumos - 01 VALIDACION PREVIA (solo lectura)
-- ============================================================
-- Base: formularios_db. No crea ni modifica nada.
-- Detenerse si alguna fila dice ERROR o YA EXISTE.
-- ============================================================

SET NOCOUNT ON;

SELECT 'Base actual' AS comprobacion, CONVERT(NVARCHAR(200), DB_NAME()) AS valor,
       CASE WHEN DB_NAME() = 'formularios_db' THEN 'OK' ELSE 'ERROR' END AS estado
UNION ALL
SELECT 'Version', CONVERT(NVARCHAR(200), SERVERPROPERTY('ProductVersion')),
       CASE WHEN CONVERT(INT, SERVERPROPERTY('ProductMajorVersion')) >= 13 THEN 'OK' ELSE 'ERROR' END
UNION ALL
SELECT 'Edicion', CONVERT(NVARCHAR(200), SERVERPROPERTY('Edition')), 'INFO'
UNION ALL
SELECT 'Compatibilidad', CONVERT(NVARCHAR(200), compatibility_level),
       CASE WHEN compatibility_level >= 100 THEN 'OK' ELSE 'ERROR' END
FROM sys.databases WHERE name = DB_NAME()
UNION ALL
SELECT 'Colacion de la base', CONVERT(NVARCHAR(200), DATABASEPROPERTYEX(DB_NAME(), 'Collation')), 'INFO'
UNION ALL
SELECT 'Modo de recuperacion', CONVERT(NVARCHAR(200), recovery_model_desc), 'INFO'
FROM sys.databases WHERE name = DB_NAME()
UNION ALL
SELECT 'Permiso CREATE TABLE', CONVERT(NVARCHAR(200), SUSER_SNAME()),
       CASE WHEN HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') = 1 THEN 'OK' ELSE 'ERROR' END
UNION ALL
SELECT 'Permiso CREATE VIEW', CONVERT(NVARCHAR(200), SUSER_SNAME()),
       CASE WHEN HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE VIEW') = 1 THEN 'OK' ELSE 'ERROR' END
UNION ALL
SELECT 'Permiso ALTER en dbo (trigger)', CONVERT(NVARCHAR(200), SUSER_SNAME()),
       CASE WHEN HAS_PERMS_BY_NAME('dbo', 'SCHEMA', 'ALTER') = 1 THEN 'OK' ELSE 'ERROR' END;

-- Ninguno de estos nombres debe existir todavia.
SELECT n.nombre AS objeto,
       CASE WHEN OBJECT_ID(N'dbo.' + n.nombre) IS NULL THEN 'OK (libre)' ELSE 'YA EXISTE' END AS estado
FROM (VALUES ('ins_insumos'), ('ins_stock_base'), ('ins_conciliaciones'), ('ins_capturas'),
             ('ins_salidas'), ('ins_historial'), ('ins_v_stock_preliminar'), ('ins_tr_salidas_absorbidas')) AS n(nombre);

-- Otros objetos con prefijo ins_ (esperado: 0 filas).
SELECT name AS otro_objeto_ins, type_desc FROM sys.objects WHERE name LIKE 'ins[_]%';

-- Nombres de restricciones que chocarian (esperado: 0 filas).
SELECT name AS restriccion_existente, type_desc FROM sys.objects
WHERE name LIKE '%[_]ins[_]%';

-- Convenciones y modulos existentes (informativo).
SELECT s.name AS esquema, t.name AS tabla, t.create_date
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id
ORDER BY s.name, t.name;

-- Triggers de base de datos que podrian intervenir el DDL (informativo).
SELECT name, is_disabled FROM sys.triggers WHERE parent_class = 0;

-- Roles del usuario de aplicacion (define que GRANT haran falta despues). Informativo.
SELECT u.name AS usuario, r.name AS rol
FROM sys.database_principals u
LEFT JOIN sys.database_role_members m ON m.member_principal_id = u.principal_id
LEFT JOIN sys.database_principals r ON r.principal_id = m.role_principal_id
WHERE u.name = 'formularios_api_sql';
