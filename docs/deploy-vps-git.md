# Atualizar os containers PMOCSYS na VPS

## Depois da instalação inicial

O timer `pmocsys-web-git-deploy.timer` consulta `origin/master` a cada cinco minutos. Ao encontrar um commit novo, atualiza o checkout e reconstrói os containers `api` e `web`. O PostgreSQL, o proxy Nginx e os volumes persistentes não são recriados.

O fluxo normal passa a ser:

```sh
git push origin master
```

Para aplicar imediatamente na VPS, sem esperar pelo timer:

```sh
systemctl start pmocsys-web-git-deploy.service
```

## Instalação inicial ou recuperação do deploy automático

Pré-requisitos: `/opt/pmocsys/.env` já configurado, acesso de leitura ao repositório via chave SSH e Docker Compose instalado. Execute no terminal da VPS:

```sh
git clone --branch master git@github.com:fabiodias345/Pmocsys.git /opt/pmocsys/source
git -C /opt/pmocsys/source config core.sshCommand 'ssh -i /opt/pmocsys/github_deploy_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new'
chmod 0755 /opt/pmocsys/source/scripts/deploy-web-vps.sh
install -m 0644 /opt/pmocsys/source/infra/systemd/pmocsys-web-git-deploy.service /etc/systemd/system/
install -m 0644 /opt/pmocsys/source/infra/systemd/pmocsys-web-git-deploy.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now pmocsys-web-git-deploy.timer
systemctl start pmocsys-web-git-deploy.service
```

O arquivo `/opt/pmocsys/.env` fica fora do repositório. A opção `--no-deps` preserva os serviços dependentes; nenhum comando deste deploy remove volumes ou recria o banco.

## Conferência

```sh
systemctl status pmocsys-web-git-deploy.timer --no-pager
journalctl -u pmocsys-web-git-deploy.service -n 50 --no-pager
docker compose --project-name pmocsys --project-directory /opt/pmocsys/source --env-file /opt/pmocsys/.env -f /opt/pmocsys/source/docker-compose.yml -f /opt/pmocsys/source/compose.production.yml ps
```

O deploy para sem atualizar se houver alterações locais no checkout ou se a branch remota não avançar linearmente. Para pausar as atualizações automáticas: `systemctl disable --now pmocsys-web-git-deploy.timer`.
