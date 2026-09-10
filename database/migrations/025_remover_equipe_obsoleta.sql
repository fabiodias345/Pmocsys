-- A operação oficial utiliza quatro equipes. Remove registros antigos da quinta equipe
-- sem afetar serviços ou usuários vinculados a outras equipes.

UPDATE users
SET team_id = NULL
WHERE team_id IN (SELECT id FROM teams WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort)));

UPDATE agenda_services
SET team_id = NULL
WHERE team_id IN (SELECT id FROM teams WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort)));

DELETE FROM team_daily_operations_history
WHERE team_id IN (SELECT id FROM teams WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort)));

DELETE FROM team_daily_operations
WHERE team_id IN (SELECT id FROM teams WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort)));

DELETE FROM team_compositions
WHERE team_id IN (SELECT id FROM teams WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort)));

DELETE FROM teams
WHERE sort = 5 AND (name = concat('Equipe ', sort) OR name = concat('E', sort));
