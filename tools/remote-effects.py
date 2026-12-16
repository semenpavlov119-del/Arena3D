"""Inspect/deploy combat effects; SSH password is read interactively, never saved."""
import getpass
import hashlib
import sys
import time
from pathlib import Path
import paramiko

root = Path(__file__).resolve().parents[1]
client = paramiko.SSHClient()
client.load_system_host_keys()
client.set_missing_host_key_policy(paramiko.RejectPolicy())
client.connect('177.203.49.108', username='root', password=getpass.getpass('SSH password: '), timeout=20)
try:
    sftp = client.open_sftp()
    if sys.argv[1] == 'inspect':
        for name in ['game.js', 'index.html']:
            data = sftp.open('/opt/arena-game/' + name, 'rb').read()
            local = (root / name).read_bytes()
            print(name, 'matches local:', hashlib.sha256(data).digest() == hashlib.sha256(local).digest())
        _, out, err = client.exec_command('cat /etc/nginx/sites-enabled/*')
        print(out.read().decode(), err.read().decode())
    elif sys.argv[1] == 'start':
        _, out, err = client.exec_command('systemctl start arena-game && systemctl is-active arena-game && curl --retry 3 --retry-delay 1 --retry-connrefused -fsS http://127.0.0.1:8080/ -o /dev/null')
        print(out.read().decode(), err.read().decode())
        assert out.channel.recv_exit_status() == 0
    elif sys.argv[1] == 'status':
        _, out, err = client.exec_command('systemctl status arena-game --no-pager; journalctl -u arena-game -n 35 --no-pager; tail -n 15 /var/log/nginx/error.log; ss -ltnp | head -n 15; free -m')
        print(out.read().decode(), err.read().decode())
    elif sys.argv[1] == 'deploy':
        stamp = time.strftime('%Y%m%d-%H%M%S')
        for name in ['game.js', 'index.html']:
            target = '/opt/arena-game/' + name
            data = sftp.open(target, 'rb').read()
            with sftp.open(target + '.backup-' + stamp, 'wb') as backup:
                backup.write(data)
            pending = target + '.effects-new'
            sftp.put(str(root / name), pending)
            sftp.chmod(pending, sftp.stat(target).st_mode & 0o777)
            sftp.posix_rename(pending, target)
            actual = sftp.open(target, 'rb').read()
            assert actual == (root / name).read_bytes()
            print(name, 'deployed and verified; backup:', target + '.backup-' + stamp)
        _, out, err = client.exec_command('systemctl is-active arena-game; curl -fsS http://127.0.0.1:8080/ | tail -n 5')
        print(out.read().decode(), err.read().decode())
finally:
    client.close()
