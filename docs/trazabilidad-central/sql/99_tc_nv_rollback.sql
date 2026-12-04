/* Trazabilidad Central - Fase 2: reversa completa. Deja formularios_db como estaba antes de 01 y 02.
   Antes: detener el refresco (quitar Trazabilidad:ConexionSql de la configuracion de Formularios.Api y reciclar).
   La tabla solo contiene copias de lectura de SAP: borrarla no pierde informacion de negocio. */
SET NOCOUNT ON;

IF DATABASE_PRINCIPAL_ID(N'trazabilidad_api_sql') IS NOT NULL
BEGIN
    IF DATABASE_PRINCIPAL_ID(N'tc_refresco') IS NOT NULL ALTER ROLE tc_refresco DROP MEMBER trazabilidad_api_sql;
    DROP USER trazabilidad_api_sql;
END;
IF DATABASE_PRINCIPAL_ID(N'tc_refresco') IS NOT NULL DROP ROLE tc_refresco;
IF OBJECT_ID(N'dbo.tc_nv', N'U') IS NOT NULL DROP TABLE dbo.tc_nv;
