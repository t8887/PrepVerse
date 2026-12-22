import numpy as np, wave, os
SR=44100
def env(n,a=0.005,r=0.12):
    t=np.arange(n)/SR; e=np.ones(n)
    ai=int(a*SR); e[:ai]=np.linspace(0,1,ai)
    e*=np.exp(-t/r); return e
def tone(f,d,a=0.005,r=0.12,h=(1,.35,.12)):
    n=int(d*SR);t=np.arange(n)/SR
    s=sum(w*np.sin(2*np.pi*f*(i+1)*t) for i,w in enumerate(h))
    return s*env(n,a,r)
def seq(notes,gap):
    out=np.zeros(int(SR*(gap*len(notes)+max(d for _,d,_ in notes)+0.1)))
    for i,(f,d,r) in enumerate(notes):
        s=tone(f,d,r=r);o=int(i*gap*SR);out[o:o+len(s)]+=s
    return out
def save(name,s,peak=0.6):
    s=s/np.max(np.abs(s))*peak
    nz=np.nonzero(np.abs(s)>1e-3)[0]; s=s[:nz[-1]+int(.02*SR)]
    fade=int(.01*SR); s[-fade:]*=np.linspace(1,0,fade)
    w=wave.open(f'assets/sounds/{name}.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR)
    w.writeframes((s*32767).astype('<i2').tobytes());w.close()
C5,E5,G5,C6,E6,G6,A4,F4=523.25,659.25,783.99,1046.5,1318.5,1568,440,349.23
save('tap',tone(1200,0.06,a=.001,r=.015,h=(1,.2)),.35)
save('correct',seq([(E5,.25,.09),(C6,.4,.18)],.09))
n=int(.38*SR);t=np.arange(n)/SR;f=np.linspace(330,220,n)
save('wrong',np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.005,.12)+.3*np.sin(4*np.pi*np.cumsum(f)/SR)*env(n,.005,.08),.45)
save('complete',seq([(C5,.3,.12),(E5,.3,.12),(G5,.3,.12),(C6,.7,.35)],.11))
save('streak',seq([(G5,.25,.1),(C6,.25,.1),(E6,.6,.3)],.08)+0)
lv=seq([(C5,.2,.08),(E5,.2,.08),(G5,.2,.08),(C6,.2,.08),(E6,.3,.12),(G6,.9,.45)],.075)
save('levelup',lv)
save('xp',tone(1760,.18,a=.002,r=.05,h=(1,.25,.05))+0.5*np.pad(tone(2349,.16,a=.002,r=.05,h=(1,.2)),(int(.05*SR),0))[:int(.18*SR)],.4)
