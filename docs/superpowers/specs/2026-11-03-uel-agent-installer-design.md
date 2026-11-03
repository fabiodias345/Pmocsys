# Robô PMOCSYS instalado no Windows

Desenho aprovado pelo usuário em 03/11/2026: distribuir o agente com Python e dependências incluídos e iniciar pelo botão **Iniciar robô**, sem PowerShell para o operador.

## Abordagem

Executável Windows com PyInstaller, instalador por usuário em LocalAppData, atalhos e protocolo `pmocsys-robot://start`. O navegador solicita a abertura ao Windows; a página verifica `/health` antes de liberar a importação. O programa mostra versão, estado e opção de fechar. Não inicia importações ao abrir.

Alternativas: manter BAT exige Python; iniciar com o Windows adiciona configuração que pode ser feita depois. Nenhuma atende tão diretamente ao botão aprovado.

## Limites

Somente o agente e a tela de importação UEL. Preservar autenticação, tokens locais, filtros, leitura IA, equipes e proteção contra duplicatas. Sem credenciais no instalador. Servidor local restrito a 127.0.0.1. Uma instância por sessão. O instalador não encerra processos arbitrários.

Windows 10/11 x64. A primeira abertura pelo navegador pode exigir confirmação. Instalador sem assinatura digital pode gerar aviso do Windows. Coordenadas e escala do SistemasHU devem ser validadas em cada máquina.

## Entrega e validação

Instalador EXE copiável, scripts reproduzíveis de build, instruções e testes de instância única, instalação, protocolo e estados do botão. Validar nesta máquina sem importar SS. Publicação no VPS deve ser distinguida da validação local.
