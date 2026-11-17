"""Task-local writer/removal fence. Kernel releases it on process death; no age-based reclaim."""
import fcntl,json,os,sys
fd=None
try:
    fd=os.open(sys.argv[1],os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
    try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        print(json.dumps({'locked':False}),flush=True);sys.exit(0)
    print(json.dumps({'locked':True}),flush=True)
    sys.stdin.buffer.read()
finally:
    if fd is not None:os.close(fd)
