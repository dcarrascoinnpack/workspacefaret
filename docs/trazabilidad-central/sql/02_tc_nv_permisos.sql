/* Trazabilidad Central - Fase 2: permisos minimos (decision D7). Lo ejecuta TI en formularios_db.
   Un rol con SELECT, INSERT y UPDATE solo sobre dbo.tc_nv. Sin DELETE, sin DDL, sin acceso a ninguna otra tabla.
   El mismo proceso (Formularios.Api) lee y escribe esa tabla, por eso basta un usuario: separar lectura y escritura en
   dos usuarios no reduciria lo que puede hacer el proceso.
   El login lo crea TI con su procedimiento habitual (contrasena fuera de este archivo). Reemplazar <LOGIN_TRAZABILIDAD>. */
SET NOCOUNT ON;

IF DATABASE_PRINCIPAL_ID(N'tc_refresco') IS NULL
    CREATE ROLE tc_refresco AUTHORIZATION dbo;

GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.tc_nv TO tc_refresco;
DENY DELETE ON OBJECT::dbo.tc_nv TO tc_refresco;

-- IF DATABASE_PRINCIPAL_ID(N'trazabilidad_api_sql') IS NULL
--     CREATE USER trazabilidad_api_sql FOR LOGIN [<LOGIN_TRAZABILIDAD>] WITH DEFAULT_SCHEMA = dbo;
-- ALTER ROLE tc_refresco ADD MEMBER trazabilidad_api_sql;
