# Atualização automática do web no VPS

O serviço `pmocsys-web-git-deploy.timer` consulta `origin/master` a cada cinco minutos. Quando encontra um commit novo, atualiza o checkout em `/opt/pmocsys/source` e reconstrói somente o serviço Docker `web`; a API, o proxy e o banco não são reiniciados.

## Instalação inicial no VPS

```sh
git clone --branch master https://github.com/fabiodias345/Pmocsys.git /opt/pmocsys/source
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
