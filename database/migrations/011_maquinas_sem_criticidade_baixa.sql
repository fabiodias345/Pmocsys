-- Máquinas sem criticidade passam a ser tratadas como BAIXA (higienização anual),
-- alinhado à regra do domínio (a agenda não fica mais bloqueada aguardando classificação).

UPDATE equipment
SET criticality = 'BAIXA'
WHERE criticality IS NULL
   OR trim(upper(translate(criticality, 'ÁÉÍÓÚÀÂÊÔÃÕÇ', 'AEIOUAEAOAOC'))) NOT IN ('ALTA', 'MEDIA', 'BAIXA');
