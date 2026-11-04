# PMOCSYS Design System

## Direção

O PMOCSYS é uma central operacional para manutenção hospitalar. A interface deve transmitir controle, segurança e leitura rápida durante a rotina de agenda, equipamentos, ordens de serviço e relatórios.

## Aplicação web atual

- Em desktop, as páginas administrativas compartilham uma barra lateral fixa, agrupada
  por operação, conformidade e gestão. O item ativo usa o destaque verde-limão.
- Em larguras de até 1100px, a barra vira um cabeçalho compacto com menu expansível;
  os formulários e painéis passam para uma coluna.
- A Visão geral mantém a foto do hospital no banner, seguida por uma faixa única com
  serviços atribuídos, concluídos, em execução e atrasados. Abaixo ficam os quatro indicadores, o progresso e o percentual
  por equipe; não repetir o resumo de O.S. em outro cartão.
- O resumo visual local está em `http://localhost:4173/dashboard.html`. O [VPS](https://pmoc.vps11788.panel.icontainer.site/dashboard.html)
  ainda exibe o layout anterior em 29/09/2026; a publicação do novo layout está pendente.

## Paleta

- `--ui-brand-dark` / `#07434c`: ações primárias, cabeçalho e títulos de maior autoridade.
- `--ui-brand` / `#0b6670`: links, foco contextual e elementos ativos.
- `--ui-accent` / `#c9ea63`: destaque, progresso e ação principal em fundos escuros.
- `--ui-ink` / `#102c32`: texto principal.
- `--ui-muted` / `#67827f`: texto auxiliar e metadados.
- `--ui-bg` / `#f2f7f5`: fundo operacional.
- `--ui-line` / `#d8e8e2`: divisórias e bordas.

Estados semânticos devem permanecer distintos: verde para concluído/ativo, âmbar para atenção ou pendência e vermelho somente para erro, atraso ou ação destrutiva.

## Tipografia e ritmo

- Usar DM Sans quando disponível, com Arial como fallback.
- Títulos devem usar `text-wrap: balance` e hierarquia sem saltos.
- Números operacionais devem usar alinhamento tabular quando comparados.
- Espaçamento base: 8px; usar múltiplos de 8px para controles e seções.
- Cartões e painéis usam raio entre 12px e 20px. Evitar empilhar cartões sem função estrutural.

## Navegação

- Desktop: cabeçalho escuro, navegação horizontal e estado ativo em limão.
- Mobile: botão de menu acessível, alvo mínimo de 44px e painel vertical com rolagem própria.
- Todo item de navegação deve apontar para uma rota ou âncora existente.
- A página atual deve expor `aria-current="page"`.

## Componentes

- Ação principal: fundo `--ui-brand-dark`, texto branco; em hero escuro, fundo `--ui-accent` e texto `--ui-brand-dark`.
- Ação secundária: fundo claro/transparente, borda `--ui-line`.
- Formulários: label visível, campo associado, tipo correto e mensagem inline para erro/sucesso.
- Tabelas: cabeçalho contrastante, rolagem horizontal controlada no mobile e estado vazio orientando a próxima ação.
- Modais: foco visível, fechamento por botão acessível e `overscroll-behavior: contain`.

## Responsividade

- Até 1100px, reduzir densidade sem reduzir texto a ponto de comprometer leitura.
- Até 820px, usar menu compacto e organizar ações em coluna ou grid.
- Nunca depender apenas de hover; toda ação deve funcionar por teclado e toque.
- Imagens devem ter dimensões explícitas; imagens abaixo da dobra usam lazy loading.

## Acessibilidade e movimento

- Todos os controles interativos devem ter foco visível via `:focus-visible`.
- Ícones decorativos usam `aria-hidden="true"`; imagens informativas usam `alt` descritivo.
- Mudanças assíncronas usam regiões `aria-live="polite"`.
- Respeitar `prefers-reduced-motion` e animar apenas propriedades necessárias.

## Evitar

- `!important` em novas regras sem motivo documentado.
- Menus com fonte menor que 12px para compensar falta de espaço.
- Links mortos, `alert()` como único retorno de operação e mensagens sem próximo passo.
- Gradientes decorativos, badges e microtextos sem função operacional.
