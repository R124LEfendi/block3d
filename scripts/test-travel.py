"""Run inside blocky-studio. Use disposable projects only."""
import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

with TemporaryDirectory() as tmp:
    studio=Path(tmp)
    (studio/'projects/example').mkdir(parents=True)
    subprocess.run(['python3','../scripts/init-episode.py','uji','--studio',tmp],check=True)
    for channel,hair in [('global','curtain'),('indonesia','wavyFringe')]:
        p=studio/'projects'/('uji-'+channel)
        assert (p/'audio/capcut').is_dir()
        assert json.loads((p/'cast.json').read_text())['hero']['hair']['style']==hair
    story=json.loads((p/'story.json').read_text())
    (p/'words.json').write_text(json.dumps(dict(speech_end=120,words=[dict(w='Go',t=0,end=120)])))
    def test(clip, start, end, frames, error='', **kwargs):
        actor=dict(character='hero',pos=start,clips=[dict(clip=clip,at=0)],
                   path=[dict(f=0,pos=start),dict(f=frames,pos=end)],**kwargs)
        story['shots']=[dict(id='test',set='fireStreet',look='DUSK_MAGENTA',actors=[actor],
                             camera=dict(keys=[dict(f=0,pos=[0,4,10],target=[0,2,0])]))]
        (p/'story.json').write_text(json.dumps(story))
        result=subprocess.run(['node_modules/.bin/tsx','scripts/build-video.ts',p],text=True,capture_output=True)
        assert (result.returncode!=0 and error in result.stderr) if error else result.returncode==0,result.stderr
        print('OK',clip,error or 'accepted')
    test('walk',[-2,2],[1,4],114,'yaw conflicts with path, slow gait',yaw=0)
    test('runLeaning',[-5,0],[0,0],58,'yaw conflicts with path, slow gait',yaw=0)
    test('walk',[-9,-2],[9,8.22],114)
    test('runLeaning',[-19.39,-3],[0,-.94],48)
    src=p/'audio/narration.wav'
    src.touch()
    t=(p/'words.json').stat().st_mtime+2
    os.utime(src,(t,t))
    test('walk',[-9,-2],[9,8.22],114,'changed after alignment')
