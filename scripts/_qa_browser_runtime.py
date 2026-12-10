"""Shared, portable lock and local Chromium launch for offline game QA."""
from contextlib import contextmanager
from pathlib import Path
import os
import tempfile
import time

def add_browser_args(cli):
    cli.add_argument('--browser',type=Path,help='local Chromium executable; if omitted use Playwright’s installed Chromium')
    cli.add_argument('--driver-libs',type=Path,help='optional directory of preinstalled browser driver libraries/SwiftShader ICD')
    cli.add_argument('--renderer-lock',type=Path,default=Path(tempfile.gettempdir())/'ripple-render.lock',help='share this file across replay workers on one host')

@contextmanager
def renderer_lock(p):
    p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('a+b') as fd:
        if os.name=='nt':
            import msvcrt
            if fd.seek(0,os.SEEK_END)==0:
                fd.write(b'\0');fd.flush()
            while True:
                fd.seek(0)
                try: msvcrt.locking(fd.fileno(),msvcrt.LK_NBLCK,1);break
                except OSError: time.sleep(.12)
            try: yield
            finally:
                fd.seek(0);msvcrt.locking(fd.fileno(),msvcrt.LK_UNLCK,1)
        else:
            import fcntl
            fcntl.flock(fd,fcntl.LOCK_EX)
            try: yield
            finally: fcntl.flock(fd,fcntl.LOCK_UN)

def launch(pw,opts,args):
    settings={'headless':True,'args':args}
    if opts.browser:
        settings['executable_path']=str(opts.browser.resolve(strict=True))
    if opts.driver_libs:
        d=opts.driver_libs.resolve(strict=True)
        env=dict(os.environ)
        if os.name=='posix':
            key='DYLD_LIBRARY_PATH' if os.uname().sysname=='Darwin' else 'LD_LIBRARY_PATH'
            env[key]=os.pathsep.join(x for x in [str(d),env.get(key,'')] if x)
        else:
            env['PATH']=os.pathsep.join([str(d),env['PATH']])
        icd=d/'vk_swiftshader_icd.json'
        if icd.is_file():
            env['VK_ICD_FILENAMES']=str(icd)
        settings['env']=env
    return pw.chromium.launch(**settings)

def cpu_name():
    import platform
    info=Path('/proc/cpuinfo')
    if info.is_file():
        try:
            for v in info.read_text().splitlines():
                if v.startswith('model name'): return v.split(':',1)[1].strip()
        except OSError:
            pass
    return platform.processor() or None
