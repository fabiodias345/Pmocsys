# Robô UEL Windows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Operador instala o robô sem Python e inicia pelo PMOCSYS.
**Architecture:** Reusar Handler do agente em aplicativo Windows; instalador inclui o pacote e registra protocolo fixo. A página consulta health com timeout e nunca inicia importação automaticamente.
**Tech Stack:** Python, Tkinter, pywin32, PyInstaller e JavaScript existente.
**Spec:** docs/superpowers/specs/2026-11-03-uel-agent-installer-design.md

## Global Constraints

- Apenas agente e importação UEL; não importar SS nos testes.
- Instalação por usuário, loopback, sem segredos, sem executar argumentos recebidos do URI.
- Reusar versão do agente e conferir compatibilidade na página.

## Review Focus

- Agente já aberto: reutilizar, sem segunda instância.
- Porta ocupada por outro programa: erro claro, sem encerrar o programa.
- URI inválido: rejeitar, sem executar comandos.
- Navegador sem instalação/permissão: orientar instalação, liberar nova tentativa.
- Pacote com caminho fora da pasta: rejeitar antes de extrair.

## Tarefas

1. Testar e implementar aplicativo desktop e instalador. Arquivos: `apps/uel-agent/desktop.py`, `installer.py`, `test_desktop.py`, `test_installer.py`. Instalar em LocalAppData, registrar protocolo e atalhos, verificar caminhos do ZIP. Uma instância por sessão com mutex. Nenhuma ação no SistemasHU ao abrir.
2. Testar e implementar botão e verificação de disponibilidade. Arquivos: `apps/web/uel-agent-launcher.js`, `uel-auto-import.js`, HTML e teste Node. Health com timeout, versão validada, protocolo fixo e espera limitada. Preservar lista de exceções e fluxo de importação.
3. Build reproduzível: `apps/uel-agent/build.py`, dependências de build e README. Gerar EXE instalador com recursos explícitos, sem .env. Rodar testes direcionados, instalar nesta máquina e verificar health/protocolo sem importar.

## Registro de execução

- Desenho aprovado; implementação autorizada na conversa. Execução local, sem publicar automaticamente.

- Aplicativo, instalador e botão implementados. Onze testes Python e quatro Node passaram. Revisão independente identificou conflito de SO_REUSEADDR no Windows: corrigido com bind exclusivo e dois testes reais.
- Build Windows gerado com Python 3.13 / PyInstaller 6.16. Instalador de teste executado, atalhos/protocolo conferidos; partida pelo protocolo e health confirmados. Pacote final 20261103.1 gerado após a correção de porta exclusiva.
