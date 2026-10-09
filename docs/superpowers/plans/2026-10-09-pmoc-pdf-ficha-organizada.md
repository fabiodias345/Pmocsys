# Organizar o PDF do PMOC

## Resumo

O PDF de referência dos Relatórios organiza os dados em blocos, tabela, fotos e assinatura. O PMOC mantém capa e conformidades e apresenta uma ficha por máquina; esta alteração torna essa ficha mais legível sem alterar os dados incluídos.

## Mudanças

- Ajustar a ficha individual do PMOC para usar cabeçalho e blocos de dados, tabela do checklist, fotos identificadas e assinatura no estilo do relatório organizado.
- Garantir uma página individual por máquina e preservar a capa/resumo e a página final de conformidades.
- Embutir uma fonte com suporte a português nos PDFs e corrigir os textos visíveis, sem modificar valores nem regras de inclusão de dados.
- Instalar a fonte Liberation Sans na imagem Linux da API para manter o mesmo resultado na VPS.
- Não alterar APIs ou tipos públicos.

## Testes e aceite

- Cobrir PDFs sintéticos com uma e várias máquinas e confirmar a contagem de páginas: capa, uma página por máquina e fechamento.
- Confirmar visualmente que cabeçalho, checklist, fotos e assinatura estão legíveis e organizados.
- Usar somente dados sintéticos na amostra; não consultar nem incluir dados de produção.

## Premissas

- “Planilha” significa tabela do checklist dentro do PDF, sem arquivo Excel.
- O escopo é a apresentação; dados, elegibilidade e conteúdo funcional permanecem iguais.
