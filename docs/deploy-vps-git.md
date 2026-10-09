# Atualização automática do web no VPS

O serviço `pmocsys-web-git-deploy.timer` consulta `origin/master` a cada cinco minutos. Quando encontra um commit novo, atualiza o checkout em `/opt/pmocsys/source` e reconstrói somente o serviço Docker `web`; a API, o proxy e o banco não são reiniciados.

## Instalação inicial no VPS

O repositório é privado. Cadastre no GitHub uma chave de deploy somente leitura gerada no VPS em `/opt/pmocsys/github_deploy_key` e configure o clone para usá-la:

```sh
git clone --branch master git@github.com:fabiodias345/Pmocsys.git /opt/pmocsys/source
git -C /opt/pmocsys/source config core.sshCommand 'ssh -i /opt/pmocsys/github_deploy_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new'
install -m 0644 /opt/pmocsys/source/infra/systemd/pmocsys-web-git-deploy.service /etc/systemd/system/
install -m 0644 /opt/pmocsys/source/infra/systemd/pmocsys-web-git-deploy.timer /etc/systemd/system/
chmod 0755 /opt/pmocsys/source/scripts/deploy-web-vps.sh
systemctl daemon-reload
systemctl enable --now pmocsys-web-git-deploy.timer
systemctl start pmocsys-web-git-deploy.service
```

O arquivo `/opt/pmocsys/.env` continua fora do clone. O deploy usa o projeto Compose `pmocsys` existente e preserva os volumes de dados.

Para conferir o timer e os logs:

```sh
systemctl status pmocsys-web-git-deploy.timer
journalctl -u pmocsys-web-git-deploy.service -n 50 --no-pager
```

Para pausar as atualizações:

```sh
systemctl disable --now pmocsys-web-git-deploy.timer
```
