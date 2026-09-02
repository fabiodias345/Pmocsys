# PMOCSYS — Resumo do projeto

## Localização

- Projeto: `D:\Desenvolver\Ar_Condicionado`
- GitHub: `https://github.com/fabiodias345/Pmocsys`

## Estado atual

- Fundação do projeto, domínio inicial e autenticação concluídos.
- PostgreSQL local ativo em `localhost:5434`.
- Login conectado à API e dashboard inicial disponível.
- Cadastro de equipamentos implementado.
- Banco local com 877 equipamentos: 786 no HU e 91 no HEHU (código HE).
- Originais da frota preservados em `docs/frota/originais/`:
  - `maquinas.csv`: 786 registros com FUEL.
  - `maquinas_he_hu_antigo_hc.csv`: planilha antiga HE/HU/HC.
- A frota possui FUELs duplicados e precisa de conferência antes da importação.
- Acesso HU/HE implementado na API e na tela de equipamentos; administrador possui visão total.
- A lista HU (`maquinas.csv`) foi importada para a unidade HU.
- A tabela de equipamentos exibe modelo, marca, série, capacidade, estabelecimento, setor e criticidade; MEDIA aparece em azul.

## Nova fase: planejamento operacional

- Especificação registrada na ADR 0006.
- Implementação será realizada em outra máquina.
- O APK deverá exigir QR Code, foto inicial, execução, foto final, checklist e assinatura antes de concluir ou faturar.
- A geração diária será uma proposta para revisão do administrador.

## Próximo passo

- Revisar e consolidar duplicidades de FUEL e registros incompletos.
- Cadastrar usuários comuns com o estabelecimento HU ou HE correspondente.
- Levar a ADR 0006 para a máquina de desenvolvimento da próxima fase.

## Acesso local

- Usuário: `smoke3@pmocsys.local`
- Senha: `SenhaSegura123`
