"""Build silent Remotion camera tests directly in final-props format, without fictional VO timings."""
from pathlib import Path
import json, shutil
root=Path(__file__).resolve().parents[1]
studio=root/'blocky-studio'
out=studio/'out'
out.mkdir(exist_ok=True)
models=studio/'public/models'
models.mkdir(parents=True,exist_ok=True)
door,chick,hen=['quaternius_cc0-'+name for name in ('door-933','chick-816','chicken-817')]
for key in (door,chick,hen):
    shutil.copyfile(root/'assets/library/models'/f'{key}.glb',models/f'{key}.glb')

def actor(yaw,faces,clips=(),pos=(-2.65,2.7),**kwargs):
    return dict(character='hero',pos=pos,yaw=yaw,faces=[dict(f=f,v=v) for f,v in faces],
                clips=[dict(at=f,clip=clip) for f,clip in clips],**kwargs)
def bird(key,h,start,end,duration,angle=0,offset=0):
    return dict(id=key,height=h,pos=start,yaw=angle,clip='Run',shadow=h*1.25,offset=offset,
                path=[dict(f=0,pos=start),dict(f=duration,pos=end)])
def shot(name,n,cam,actor=None,birds=(),opened=False):
    doorKeys=[dict(f=0,v=97 if opened else 0)]
    if name=='door': doorKeys.extend([dict(f=5,v=-3,ease='sine'),dict(f=21,v=97,ease='backOut')])
    gate=dict(id=door,pos=[0,0,0],height=7,hinge=dict(nodes=['Door','DoorHandle'],keys=doorKeys))
    look=dict(lights=dict(hemi=dict(sky='#fffaff',ground='#ffdbae',intensity=1.7),
                          key=dict(color='#ffefd3',intensity=2.15,**{'from':[-.65,1,.72]},mapSize=2048)),
              post=dict(toneMapping='none',exposure=1,bloom=dict(strength=0),grade=dict(saturation=1.07,contrast=1.02,lift=[0]*3,gain=[1]*3,gamma=1,vignette=0)))
    return dict(id=name,set='coop',look='DAY_SUN',lookOverrides=look,frames=n,motionBlur='off',
                shadow=dict(focus=[0,2,2],extent=9),actors=[actor] if actor else [],models=[gate,*birds],
                camera=dict(fov=47,keys=[dict(f=f,pos=p,target=t,ease='sine') for f,p,t in cam]))
shots=[
 shot('walk',32,[(0,[-3,4.6,14],[-7.9,3,2]),(31,[1,4.5,15],[-2.5,3.1,1.6])],
      actor(78,[(0,'bigHappy'),(25,'worried')],[(0,'walk')],pos=[-8.4,2.7],
            path=[dict(f=0,pos=[-8.4,2.7]),dict(f=30,pos=[-2.65,2.7])])),
 shot('listen',26,[(0,[1.1,4.9,8.6],[-2.4,4.12,2.45]),(25,[1.9,4.7,7.7],[-2.4,4.16,2.45])],
      actor(44,[(0,'worried'),(14,'nervous')],[(0,'listenAtDoor')],look=[.04,.015])),
 shot('door',33,[(0,[-2,3.4,12],[0,3,0]),(32,[-1,1.4,8],[0,1.85,.3])],
      birds=[bird(chick,1.4,[0,0,-3.8],[0,0,2],32)]),
 shot('tiny',27,[(0,[1.1,1.42,6.9],[0,.96,2]),(26,[1.6,1.2,8.4],[0,.9,4.3])],
      birds=[bird(chick,1.4,[0,0,2],[0,0,4.3],26,-15,offset=32)],opened=True),
 shot('smile',28,[(0,[.8,3.9,8.55],[-2.65,4,2.5]),(27,[.3,3.65,8.9],[-1.95,3.97,3.2])],
      actor(40,[(0,'worried'),(6,'happyArcs'),(21,'hollowShock')],[(0,'spotChick')]),opened=True),
 shot('mother',43,[(0,[-1,3.3,17.3],[-1.15,3.25,1.9]),(24,[-1.35,3.3,16.4],[-1.1,3.05,2.5]),(42,[.39,3.45,15.75],[.39,3.19,10.3])],
      actor(32,[(0,'hollowShock'),(9,'scream'),(32,'nervous')],[(7,'startledHop')]),
      birds=[bird(hen,4.65,[0,0,-2.5],[0,0,9.45],42,-5),bird(chick,1.4,[1.25,0,6],[4,0,12],28,26)],opened=True)]
for channel in ['global','indonesia']:
    cast=json.loads((root/'channels'/f'{channel}.json').read_text())
    props=dict(audio='audio/coop.wav',scale=1,captions=[],shots=dict(width=720,height=1280,fps=30,cast=cast,shots=shots))
    (out/f'{channel}.json').write_text(json.dumps(props,indent=2))

# Frame-locked foley and a short original plucked motif. Source recordings stay in the submodule.
from array import array
from math import exp, sin, tau, tanh
import subprocess, wave
rate=48000
mix=[0.]*(189*1600)
credits=json.loads((root/'extra-sounds/credits.json').read_text())
library=json.loads((root/'extra-sounds/manifest.json').read_text())
used=set()
def layer(key,frame,source,duration,gain,speed=1):
    used.add(key)
    file=root/'extra-sounds'/library[key]
    command=['ffmpeg','-v','error','-i',str(file),'-ss',str(source),'-t',str(duration*speed),
             '-ac','1','-ar',str(round(rate/speed)),'-f','s16le','-']
    pcm=array('h',subprocess.check_output(command))
    start=frame*1600
    volume=gain/max(map(abs,pcm))
    for i,x in enumerate(pcm[:len(mix)-start]):
        mix[start+i]+=x*volume*min(1,i/90,(len(pcm)-i)/1200)

def note(frame,freq,level=.1):
    for i in range(min(22000,len(mix)-frame*1600)):
        t=i/rate
        phase=tau*freq*t
        mix[frame*1600+i]+=level*min(1,t*270)*exp(-9*t)*(sin(phase)+.3*sin(phase*2.01)+.13*sin(phase*4.08))

layer('nature.birds_morning',0,1,6.3,.075)
for i,t in enumerate([0,12,24]):
    layer('foley.step_hard',t,[.18,1.37,1.91][i],.29,.34)
    note(t,[293.66,369.99,440][i])
layer('foley.door_knock',26,.04,.88,.36)
note(44,246.94,.09)
layer('foley.door_opening',59,0,1.26,.36)
layer('trans.whoosh',62,.26,.43,.13)
layer('nature.chick',77,.17,1.58,.28)
for t in range(78,118,5):
    layer('foley.step_hard',t,.18,.09,.075,1.75)
for t,f in [(90,587.33),(95,739.99),(101,880),(114,659.26),(122,987.77),(126,1174.66)]:
    note(t,f,.085)
layer('ui.bell',124,.02,.55,.125)
layer('impact.wood',139,.03,.45,.4,.77)
layer('nature.rooster',146,.03,1.43,.41,1.12)
for n,t in enumerate(range(146,189,7)):
    layer('foley.step_hard',t,.18,.22,.15+n*.035,.74)
    note(t,146.83-n*6,.14)
layer('trans.whoosh',176,.24,.43,.25,.84)
for i in range(1440):
    mix[-1-i]*=i/1440
with wave.open(str(out/'coop.wav'),'wb') as audio:
    audio.setparams((1,2,rate,0,'NONE',''))
    audio.writeframes(array('h',(int(29500*tanh(1.7*x)) for x in mix)).tobytes())
(out/'coop-credits.md').write_text('# Audio\n\n'+'\n'.join(
    f"- [{credits[k]['title']}]({credits[k]['page']}) — {credits[k]['creator']} · {credits[k]['licence']}" for k in sorted(used))
    +'\n\n# GLB\n\n'+'\n'.join(f"- [{k}]({json.loads((root/'assets/models.json').read_text())[k]['page']})" for k in (door,chick,hen))+'\n')
audio_dir=studio/'public/audio'
audio_dir.mkdir(parents=True,exist_ok=True)
shutil.copyfile(out/'coop.wav',audio_dir/'coop.wav')
