#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

if [[ $(systemctl show arena-game.service -p LoadState --value 2>/dev/null) == loaded ]]; then
    if ! systemctl is-active --quiet arena-game.service; then
        sudo systemctl start arena-game.service
    fi
    systemctl status arena-game.service --no-pager
    exit 0
fi

if [[ ! -x .venv/bin/python || ! -f arena_server.py ]]; then
    echo "Нужны arena_server.py и установленное окружение .venv в папке игры." >&2
    exit 1
fi

exec 9>.arena.lock
if ! flock -n 9; then
    echo "Сервер уже запущен. Журнал: $PWD/arena.log"
    exit 0
fi

nohup .venv/bin/python -u arena_server.py </dev/null >>arena.log 2>&1 &
pid=$!
sleep 1
if ! kill -0 "$pid" 2>/dev/null; then
    tail -n 20 arena.log >&2
    exit 1
fi
echo "Сервер запущен (PID $pid). Журнал: $PWD/arena.log"
