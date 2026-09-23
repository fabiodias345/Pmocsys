# ADR 0005: segregação de acesso por estabelecimento

- Status: aceito
- Data: 2026-09-02

## Decisão

O PMOCSYS separa a frota por estabelecimento: Hospital Universitário (HU) e Ambulatório de Especialidades do Hospital Universitário (AEHU). Cada equipamento pertence a um estabelecimento e pode ser identificado também pelo setor interno, como Centro Cirúrgico, UTI ou Farmácia.

Usuários comuns recebem um estabelecimento de escopo e só podem consultar, criar ou editar equipamentos vinculados a ele. O administrador não possui restrição de estabelecimento e pode consultar os dois. A API aplica essa regra; filtros da interface são apenas uma conveniência visual.

## Consequências

A tela de equipamentos exibe estabelecimento e setor, oferece filtros HU/AEHU ao administrador e mantém o setor homônimo separado dentro de cada estabelecimento. A tabela `users` passa a referenciar `establishments`, enquanto `units` e `equipment` preservam o mesmo escopo para impedir mistura entre HU e AEHU. A tabela exibe a criticidade entre setor/local e ações; `ALTA` permanece em vermelho, `MEDIA` em azul e `BAIXA` em verde.
