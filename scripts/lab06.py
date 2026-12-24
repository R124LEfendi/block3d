from pathlib import Path
import json
cast={}
for n in ['Rocky','Pubed']:cast[n.lower()]=json.load(open('../channels/'+n+'-06.json'))['hero']
others=json.load(open('projects/loker-ketujuh-indonesia/cast.json'))
cast.update({k:others[k] for k in ['ria','ari','bayu']})
def actor(k,x,z,yaw,face='dotSmile'):
 return dict(character=k,pos=[x,z],yaw=yaw,faces=[dict(f=0,v=face)],look=[.018 if yaw>0 else -.018,0])
actors=[actor('rocky',-3,3,26),actor('pubed',3,-4,-31),actor('ria',-5,-12,60),actor('ari',-1,-18,-40),actor('bayu',-4,-20,38)]
actors[1]['clips']=[dict(at=117,clip='wave')]
actors[3].pop('yaw');actors[3].update(path=[dict(f=0,pos=[-1,-18]),dict(f=90,pos=[-1,-7])],clips=[dict(at=0,clip='walk'),dict(at=90,clip='wave')])
shots=[]
def shot(name,views):
 keys=[dict(f=t,pos=p,target=q) for t,p,q in views]
 shots.append(dict(id=name,set='market06',look='DAY_COOL',lookOverrides=dict(lights=dict(hemi=dict(sky='#fff4e6',ground='#c7d9ff',intensity=1.8),key=dict(color='#fff0c4',intensity=2.25,**{'from':[.5,1,.62]},mapSize=1024,shadow=True))),motionBlur='off',frames=keys[-1]['f']+1,actors=actors,camera=dict(fov=42,keys=keys)))
shot('lane',[(0,[0,21,29],[0,5,-3]),(40,[.5,6.5,16],[-2,3.5,2]),(70,[.3,4.5,10],[-3,3.67,3]),(99,[.1,4.42,9.8],[-3,3.62,3]),(133,[-1,5.6,8],[3,5,-4]),(166,[-1,4.6,2.8],[3,3.65,-4]),(193,[-.6,4.1,2.42],[3,3.59,-4])])
actors=[dict(a) for a in actors if a['character']!='ari']
shot('reverse',[(0,[2.25,5.7,-8],[-2,3.96,3]),(39,[.1,5.05,-7.5],[-3,3.64,3]),(72,[1.5,5.1,-4],[-7,5,2]),(115,[3,5.1,1],[-8,5,1])])
Path('out/demo06.json').write_text(json.dumps(dict(scale=1,shots=dict(width=540,height=960,fps=30,shots=shots,cast=cast),captions=[])))
