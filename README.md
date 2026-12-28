# BeerWrapped-api
API Per a l'aplicació del Beer Wrapped

## Canvis a la base de dades
En arrencar, l'API aplica els fitxers de `sql/` que encara no s'han aplicat i els apunta a la taula `schema_migrations`. L'usuari de la base de dades ha de tenir permís per crear i modificar taules.

Per canviar l'estructura, afegeix un fitxer amb el número següent (`003_descripcio.sql`) i no modifiquis els anteriors. Fes servir `IF NOT EXISTS`, perquè es pugui repetir si falla a mitges.
