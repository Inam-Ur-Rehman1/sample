import base64, os, sys, subprocess
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path.cwd();frames=int(sys.argv[1]) if len(sys.argv)>1 else 240; fps=60
start=int(sys.argv[3]) if len(sys.argv)>3 else 0
scale=float(sys.argv[4]) if len(sys.argv)>4 else 1
output=(sys.argv[2] if len(sys.argv)>2 else "E02 - Sleep and focus - design preview.mp4")
with ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),args=['--enable-unsafe-swiftshader'])
 page=browser.new_page(viewport={'width':720,'height':1280})
 page.on('pageerror',lambda e: print('PAGE ERROR',e,file=sys.stderr))
 page.goto(f'http://127.0.0.1:{server.server_port}/design/sleep-focus.html?scale={scale}')
 page.wait_for_function('typeof draw === "function"')
 encoder=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',str(fps),'-i','-','-an','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-preset','veryfast','-crf','17','-movflags','faststart',output],stdin=subprocess.PIPE)
 for i in range(frames):
  data=base64.b64decode(page.evaluate('t=>draw(t)',(start+i)/fps))
  if start==0 and scale==1 and i in (52,200,360):Path(f'design-frame-{i}.jpg').write_bytes(data)
  encoder.stdin.write(data)
  if i%60==0: print(f'{i}/{frames}',flush=True)
 encoder.stdin.close()
 assert encoder.wait()==0
 browser.close();server.shutdown()
