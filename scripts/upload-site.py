"""Uploads release/site to htdocs over encrypted FTP. Never deletes anything. Run: python scripts/upload-site.py [--check]
The hosting user name and password are read from private/hosting-user.txt and private/hosting-password.txt, and never printed."""
import ftplib, io, pathlib, ssl, sys, time
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, HOST = ROOT / 'release/site', 'ftpupload.net'

class TLS(ftplib.FTP_TLS):
    """Uses the control connection's TLS session for data too, which many servers ask for."""
    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        return self.context.wrap_socket(conn, server_hostname=self.host, session=self.sock.session), size

def connect():
    user = (ROOT / 'private/hosting-user.txt').read_text(encoding='utf-8-sig').strip()
    pw = (ROOT / 'private/hosting-password.txt').read_text(encoding='utf-8-sig').strip()
    if not pw: sys.exit('private/hosting-password.txt is empty')
    f = TLS(HOST, timeout=60, context=ssl.create_default_context()); f.login(user, pw); f.prot_p(); f.cwd('/htdocs'); return f

def sizes(f, folder):
    out = {}
    def line(l):
        p = l.split(None, 8)
        if len(p) == 9 and p[8] not in ('.', '..'): out[p[8]] = -1 if l[0] == 'd' else int(p[4])
    f.retrlines(f'LIST -a /htdocs/{folder}', line); return out

def again(f):
    try: f.close()
    except OSError: pass
    for n in range(12):
        time.sleep(3 + n * 5)
        try: return connect()
        except (OSError, EOFError) as e: print('waiting for the server', type(e).__name__)
    sys.exit('The server does not answer. Run this again later, it continues where it stopped.')

def main():
    files = [p.relative_to(SITE).as_posix() for p in SITE.rglob('*') if p.is_file()]
    # The server first, so sync returns soonest. The pages after the app files they point at. Fonts last: text shows without them.
    files.sort(key=lambda p: (0 if p.startswith('api/') else 3 if p.endswith('.woff2') else 2 if '/' not in p else 1, p))
    f = connect(); top = sizes(f, ''); print('htdocs now:', ', '.join(sorted(top)) or 'empty')
    for d in sorted({p.split('/')[0] for p in files if '/' in p}):
        if d not in top:
            if '--check' in sys.argv: print('missing folder', d)
            else: f.mkd('/htdocs/' + d); top[d] = -1
    have = {d: sizes(f, d) for d in ('api', 'assets') if d in top}; have[''] = top
    def there(p):
        d, _, n = p.rpartition('/'); got, want = have.get(d, {}).get(n, -1), (SITE / p).stat().st_size
        return got >= want if p.endswith('.png') else got == want  # the host saves pictures again, a little larger
    # Names in assets change with their content, so the same size means the same file. Others are always sent.
    todo = [p for p in files if not (p.startswith('assets/') and there(p))]
    print(len(files), 'files,', len(todo), 'to send')
    if '--check' in sys.argv: return
    for i, p in enumerate(todo, 1):
        for go in range(12):
            try: f.storbinary('STOR /htdocs/' + p, io.BytesIO((SITE / p).read_bytes())); break
            except (OSError, EOFError, ftplib.Error) as e:
                if go == 11: raise
                print('again', p, type(e).__name__, str(e)[:80]); f = again(f)
        if i % 20 == 0 or i == len(todo): print(i, 'of', len(todo), flush=True)
    f = again(f)  # a fresh connection for the last check
    have = {'': sizes(f, ''), 'api': sizes(f, 'api'), 'assets': sizes(f, 'assets')}
    bad = [p for p in files if not there(p)]; print('wrong or missing:', bad or 'none')

if __name__ == '__main__':
    for n in range(40):  # free hosting drops connections often; every start continues where the last one stopped
        try: main(); break
        except (OSError, EOFError) as e: print('starting again', type(e).__name__, flush=True); time.sleep(5)
    else: sys.exit('The server does not answer. Run this again later.')
