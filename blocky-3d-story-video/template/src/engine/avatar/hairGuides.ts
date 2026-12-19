type Point = [number, number, number];
export type GuidedStyle = "sidePart" | "bob" | "long" | "ponytail" | "bun";
type Lock = (radius: number, ...points: Point[]) => void;

// Guides in head space, chin at zero. Keep the eyes and the shoulder box clear.
export function hairGuides(style: GuidedStyle, lock: Lock, rand: () => number) {
  const short = style === "sidePart", bob = style === "bob", long = style === "long";
  const tied = style === "ponytail" || style === "bun";
  for (const s of [-1,1]) {
    // The part follows a curve from forehead to crown. Fan out from it,
    // then curl the ends toward the jaw or separate them over the shoulders.
    const part = short ? -.29 : long ? .09 : -.04;
    for (let i=0; i<12; i++) {
      const t=i/11, a=.97+2.16*t;
      const radial = (r:number,y:number,offset=0): Point =>
        [s*r*Math.sin(a+offset),y,r*Math.cos(a+offset)];
      const root: Point = [part*(1-t),1.37,.28-.56*t];
      const ridge: Point = [part*.6+s*.31*Math.sin(a),1.5+.05*rand(),.34*Math.cos(a)];
      const shoulder=radial(.578,1.27+.1*rand(),-.08);
      const bend=radial(.68,.93+.09*rand());
      const w=.145+.035*rand();
      if (short || tied) {
        const end = .68-.3*t+.09*rand();
        lock(w,root,ridge,shoulder,bend,radial(.64,end+.1,.14),radial(.59,end,.27));
        if (i%2===0) lock(.033, ridge, radial(.615,1.36),radial(.75,1.05,.04),radial(.69,end+.08,.25));
      } else if (bob) {
        const end=.015+.15*t+.055*rand();
        lock(w+.025,root,ridge,shoulder,bend,radial(.745,.49),radial(.71,end+.12,-.04),radial(.60,end,-.12));
        lock(.04,shoulder,radial(.745,.86),radial(.8,.44),radial(.65,end-.025,-.07));
      } else {
        const front = i<3, y=-.67-.26*rand()+.22*(i===0?1:0);
        const x=s*(front ? .64+.075*i : .78*Math.sin(a));
        const z=front ? .66-.036*i : -.68-.12*t;
        const wave=(.05+.06*rand())*(i%3===0 ? -.6 : 1);
        lock(.187,root,ridge,shoulder,bend, [x+s*wave,.42,z*.85],
          [x,.08,z],[x-s*wave,-.24,z-.04],[x+s*wave,y+.14,z],[x+.09*s*Math.sin(i*2.1),y,z+.05]);
        lock(.042,shoulder,radial(.745,.83),[x+s*wave,.4,z],[x,.03,z*1.1],
          [x-s*wave,-.28,z*1.1],[x+s*wave,y+.12,z*1.07]);
      }
    }
    if (!short && !bob) {
      lock(.116,[part,1.4,.17],[s*.21,1.51,.38],[s*.44,1.24,.55],
        [s*.53,.92,.48],[s*.59,.68,.39],[s*.55,.44,.46],[s*.65,.33,.47]);
      lock(.037,[s*.1,1.42,.34],[s*.34,1.34,.603],[s*.49,1.02,.54],
        [s*.55,.76,.48],[s*.49,.58,.51]);
    }
  }
  if (short) {
    for(let i=0;i<6;i++){
      const t=i/5;
      lock(.128,[-.32,1.31,.24-.25*t],[-.13,1.37+.19*t,.52-.34*t],
        [.18,1.13+.39*t,.65-.32*t],[.48,1.04+.34*t,.5-.34*t],
        [.66,.91+.18*t,.24-.28*t],[.66,.81+.15*t,.07-.25*t]);
      lock(.092,[-.28,1.36,.23-.18*t],[-.46,1.29+.1*t,.47-.33*t],
        [-.6,1.06+.13*t,.36-.34*t],[-.65,.8+.12*t,.21-.3*t]);
    }
    lock(.078,[-.28,1.38,.25],[-.33,1.31,.55],[-.43,1.1,.57],[-.55,.97,.42]);
    lock(.045,[-.28,1.32,.36],[-.12,1.24,.661],[.17,1.056,.687],[.4,1.01,.57]);
    lock(.025,[-.31,1.28,.42],[-.23,1.15,.66],[.04,1.027,.7],[.24,1.01,.63]);
  } else if (bob) {
    for(let i=-4;i<=4;i++){
      const x=i*.105,z=.68-.72*x*x;
      lock(.111,[0,1.38,.02],[x*.55,1.47,.34],[x-.044,1.26,z-.03],
        [x,1.075,z],[x+.032*Math.sin(1.3*i),.95+.085*rand(),z-.022]);
    }
  } else {
    // Cross the leading edge of the base with fine, asymmetric face-framing locks.
    const part = long ? .09 : -.08;
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const u=i/2;
        lock(.102,[part,1.42,.16],[part+s*.05,1.41+.06*u,.49],
          [part+s*.16,1.2+.15*u,.663-.045*u],[s*.39,1.027+.11*u,.613],
          [s*.535,.84+.15*u,.484],[s*.59,.74+.12*u,.33]);
      }
      lock(.033,[part,1.35,.45],[part+s*.08,1.22,.679],[s*.24,1.047,.67],
        [s*.43,.97,.591],[s*.5,.87,.513]);
    }
    for(const s of [-1,1]) for(let i=0;i<4;i++){
      const t=i/3;
      lock(.13,[0,1.36,.1],[s*.12,1.52,.32-.2*t],[s*.32,1.4+.075*t,.54-.17*t],
        [s*.52,1.16+.14*t,.51-.12*t],[s*.67,.88+.14*t,.27-.12*t]);
    }
  }
  if (style==="ponytail") {
    // A common tie, then arcs clearing the neck before falling in staggered waves.
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7, x=Math.sin(a)*.245, z=Math.cos(a)*.165;
      lock(.139,[0,1.19,-.31],[x*.52,1.38,-.58],[x,1.36+z,-.84],
        [x+.11,.95,-.985+z],[x+.18,.48,-.94+z],[x+.08,.05,-.81+z],
        [x-.02,-.28,-.85+z],[x+.08+.11*Math.sin(2*a),-.41-.26*rand(),-.97+z]);
    }
    lock(.11,[-.16,1.28,-.6],[-.14,1.49,-.62],[0,1.54,-.64],[.15,1.49,-.62],[.16,1.28,-.6]);
  }
  if (style==="bun") {
    // Overlapping loops wind around a slightly tilted knot.
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const spiral=(r:number,h:number,turn:number):Point =>
        [r*Math.sin(a+turn)+.05,h+.028*Math.sin(a),r*Math.cos(a+turn)-.22];
      lock(.121,spiral(.11,1.32,0),spiral(.275,1.48,.42),spiral(.297,1.68,.96),
        spiral(.17,1.821,1.54),spiral(.018,1.77,2.2),spiral(.09,1.56,2.6));
    }
  }
}
