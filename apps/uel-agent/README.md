# Agente local UEL

Este agente lê a consulta do SistemasHU aberta pelo administrador. Ele só aplica filtros, abre detalhes e captura imagens. Ele não altera nem cancela solicitações na UEL.

## Primeiro uso neste computador

1. Execute `PMOCSYS-Robo-Instalar.exe` uma vez por usuário Windows. Não precisa instalar Python nem usar PowerShell. O instalador cria atalhos na Área de Trabalho e no menu Iniciar.
2. **Antes de iniciar o robô**, abra o SistemasHU, faça o login e deixe maximizado em **Consulta de Solicitação de Serviço**.
3. Abra Ordens de Serviço no PMOCSYS, entre em **Solicitação automática** e clique em **Iniciar robô**. Confirme que a consulta está aberta e autorize o navegador a abrir o programa. Aguarde a mensagem de robô conectado.
4. Feche o agente antigo e execute o instalador da versão `20261105.2`.
5. Informe as datas inicial e final no PMOCSYS e use **Processar período**.

Se o Windows não ativar o SistemasHU, clique na janela dele durante os primeiros 30 segundos após iniciar o processamento. O agente espera a ativação para continuar.

O robô filtra Situação `DIR. AO SETOR`, Órgão Exec. `80 / 040700` e o período informado. Deixa os campos Número e Serviço Sol. vazios para revisar todos os resultados no intervalo. As datas precisam estar no mesmo ano. O robô confirma os filtros antes de abrir as solicitações e evita duplicar o mesmo número/ano no lote.

O agente exige uma janela de pelo menos 1020 x 690 pixels e usa as coordenadas do layout validado em 30/10/2026. Antes de usar em outra escala de exibição ou computador, calibre e valide as coordenadas em uma consulta de teste.

As capturas dos detalhes vão ao endpoint de leitura por IA do PMOCSYS. A chave fica no servidor. A IA identifica solicitações de ar-condicionado. Tipo `22` é instalação e entra como Movimentação sem FUEL/QR Code; Tipo `223` é Corretiva e exige FUEL/QR Code. Outro tipo de serviço de ar-condicionado e leituras incertas entram em exceções persistentes; solicitações sem relação com ar-condicionado são desconsideradas. O administrador marca as solicitações canceladas na UEL para o PMOCSYS enviar o aviso ao solicitante.


## Instalação em outras máquinas

Copie somente `PMOCSYS-Robo-Instalar.exe` para Windows 10/11 x64 e execute. Não copie o repositório nem arquivos `.env`. Cada usuário deve instalar no próprio perfil. Valide a escala de exibição e uma solicitação antes de usar o lote.

O programa fica em `%LOCALAPPDATA%\PMOCSYS\Robo\<versão>`. Os atalhos e o protocolo `pmocsys-robot://start` são registrados só para o usuário. O agente aceita somente esse URI fixo; nenhum argumento do navegador é executado como comando. Uma segunda abertura não cria outro agente. Use **Fechar robô** na janela do programa para encerrá-lo. Para atualizar, pare a importação e feche a versão antiga antes de executar o novo instalador.

O instalador ainda não tem assinatura digital; o Windows ou a política da instituição podem bloquear sua execução. Não contorne bloqueios: solicite a liberação à TI. A primeira abertura no navegador pode pedir autorização para abrir o programa e acessar a rede local.

## Gerar o instalador (desenvolvimento)

Em Windows x64 com Python 3.13, na raiz do projeto:

```powershell
python -m venv output/uel-build-env
.\output\uel-build-env\Scripts\python.exe -m pip install -r apps/uel-agent/requirements-build.txt
.\output\uel-build-env\Scripts\python.exe apps/uel-agent/build.py
```

Saída: `output/uel-agent/dist/PMOCSYS-Robo-Instalar.exe` e cópia local em `apps/web/downloads/PMOCSYS-Robo-Instalar.exe`. O SHA256 fica em `output/uel-agent/SHA256.txt`. Os binários não são versionados no Git. Para publicar, crie um GitHub Release com a tag `uel-agent-<versão>` e anexe `PMOCSYS-Robo-Instalar.exe`; o botão do PMOCSYS aponta para esse ativo.

O build empacota apenas o executável e suas dependências, sem credenciais, capturas ou arquivos do projeto. O BAT antigo fica disponível apenas para desenvolvimento.
