// Winter nocturne. profiles v20261224e: desktop full quality (DPR<=2, 60fps,
// 64px points, alps 2048 / garden 512, AA on); mobile (coarse/narrow) DPR<=1.25
// with adaptive drop to 1.0, 45fps (10fps after t>=30 finale), 48px points,
// alps 1024 / garden 256, AA off. Mobile particle count unchanged: 20360.
// All motion is sampled from one clock; no per-play tweens.
(() => {
  'use strict';

  const stages = [
    ['gift', 0], ['tree', 3.4], ['shatter', 6.8], ['cloud', 9.8],
    ['regather', 13], ['ribbon', 16.4], ['heart', 19.4], ['wish', 22]
  ];
  const { sin, cos, sqrt, pow, PI, min, max, abs, floor } = Math;
  const tau = PI * 2;
  function smooth(a, b, x) {
    const t = min(1, max(0, (x - a) / (b - a)));
    return t*t*(3 - 2*t);
  }
  // Stable landscape, branches and ornaments across resizes.
  function randomStream(seed) {
    return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  }
  let engine, ready, target, pending = false, notify = () => {};
  window.ChristmasTree = {
    init(canvas) {
      if (canvas === target && ready) return ready;
      engine?.dispose();
      engine = null;
      target = canvas;
      const job = import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js')
        .then(T => {
          if (ready !== job) return;
          engine = build(T, canvas);
          if (pending) {
            pending = false;
            engine.restart();
          }
        }).catch(error => {
          if (ready === job) ready = null;
          throw error;
        });
      ready = job;
      return ready;
    },
    play() {
      pending = !engine;
      engine?.restart();
    },
    onStage(callback) { notify = callback; }
  };

  function paper(w, h = w) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext('2d');
  }

  // Bake moonlit relief once. Sweep a ridged height field from the distant
  // divide towards the lake; adjacent samples give slope and snow exposure.
  function alps(mobile) {
    const w = mobile ? 1024 : 2048, h = w/4;
    const ctx = paper(w,h), pixels = ctx.createImageData(w,h);
    const rand = randomStream(3182);
    const table = Float32Array.from({ length:65536 }, rand);
    const octaves = [1,2,4,8,16,32,64].map(k => [k,.23/pow(k,.94)]);
    function noise(x,y) {
      const i = floor(x), j = floor(y), a = x-i, b = y-j;
      const k = (i+256*j)&65535;
      return (table[k]*(1-a)+table[(k+1)&65535]*a)*(1-b)
        + (table[(k+256)&65535]*(1-a)+table[(k+257)&65535]*a)*b;
    }
    const last = new Float32Array(w);
    for (let layer=0; layer<2; layer++) {
      const peaks = layer
        ? [[.02,.39],[.108,.72],[.19,.49],[.26,.32],[.36,.41],[.47,.23],
           [.60,.34],[.685,.51],[.77,.45],[.848,.745],[.925,.59],[.99,.36]]
        : [[0,.54],[.18,.67],[.31,.56],[.45,.43],[.56,.51],[.71,.67],[.93,.72]];
      if (mobile && layer) peaks.push([.205,.73],[.805,.71]);
      last.fill(0);
      const steps = h/2;
      for (let j=0; j<steps; j++) {
        const z = j/steps;
        let prev = 0;
        for (let i=0; i<w; i++) {
          const x = i/w;
          const u = x + .115*z*sin(24*x+layer*3)+.058*z;
          let ridge = .08;
          for (const [px,py] of peaks) ridge = max(ridge,py-abs(u-px)*5.1);
          let relief = 0;
          for (const [k,amplitude] of octaves) {
            const n = noise((u*29+layer*45)*k, (z*1.85+2*layer)*k);
            relief += (.5-abs(n*2-1)) * amplitude;
          }
          const y = (ridge + relief - z*1.16 + .075)*h;
          const dx = prev-y, dz = j ? (last[i]-y)*.5 : 1;
          prev = y;
          const end = min(h-2,Math.ceil(last[i]));
          const facing = (x<.5 ? dx : -dx);
          const light = smooth(-.8,1.25,(facing+.15*dz)/sqrt(.6+dz*dz*.23));
          const frost = smooth(.03,.51,y/h+.26*relief+.19*light-.065*abs(dx));
          const sun = pow((.08+.92*light)*(.05+.95*frost),1.85);
          const fog = (1-smooth(0,.47,y/h))*.62 + (1-layer)*.29;
          for (let l=max(0,Math.ceil(y)); l<end; l++) {
            const p = ((h-1-l)*w+i)*4;
            pixels.data[p]   = (4+36*sun)*(1-fog)+7*fog;
            pixels.data[p+1] = (7+49*sun)*(1-fog)+12*fog;
            pixels.data[p+2] = (14+68*sun)*(1-fog)+23*fog;
            pixels.data[p+3] = 255;
          }
          last[i] = y;
        }
      }
    }
    ctx.putImageData(pixels,0,0);
    return ctx;
  }

  // Tile of overlapping soft petals. Paint across the wrap seam before
  // defocusing; mipmaps then filter the folds as they recede into mist.
  function garden(mobile) {
    const w = mobile ? 256 : 512, pad = 52, rand = randomStream(345);
    const c = paper(w+2*pad);
    c.fillStyle = '#260000';
    c.fillRect(0,0,c.canvas.width,c.canvas.height);
    c.translate(pad,pad);
    for (let i=0; i<268; i++) {
      const x = rand()*w, y = rand()*w, r = 12+22*rand();
      const tone = .68+.32*rand(), phase = tau*rand();
      const petals = [];
      for (let j=0; j<14; j++) {
        const u = 1-j/16;
        petals.push([phase+j*2.4+.67*rand(), u, (.27+.53*rand())*u,
          floor(tone*(130+125*rand())*(1.03-.28*u))]);
      }
      for (const dx of [0,x<w/2?w:-w]) for (const dy of [0,y<w/2?w:-w]) {
        if (abs(x+dx-w/2)>w/2+pad || abs(y+dy-w/2)>w/2+pad) continue;
        c.save();
        c.translate(x+dx,y+dy);
        c.rotate(phase);
        c.scale(.86*r,r);
        c.fillStyle = '#180000';
        c.beginPath();
        c.arc(0,0,.94,0,tau);
        c.fill();
        for (const [a,u,b,value] of petals) {
          c.save();
          c.rotate(a);
          c.translate(.16*sin(a*3.),.23*cos(a*5.));
          const petal = c.createLinearGradient(0,.26*u,0,.98*u);
          petal.addColorStop(0,'#200000');
          petal.addColorStop(.65,'rgb('+floor(.66*value)+',0,0)');
          petal.addColorStop(1,'rgb('+value+',0,0)');
          c.fillStyle = petal;
          c.beginPath();
          c.moveTo(-b,.43*u);
          c.quadraticCurveTo(.11,u*1.54,b,.39*u);
          c.quadraticCurveTo(0,.38*u,-b,.43*u);
          c.fill();
          c.restore();
        }
        c.restore();
      }
    }
    const tile = paper(w);
    tile.filter = 'blur(1.7px)';
    tile.drawImage(c.canvas,-pad,-pad);
    // Pack seamless, smooth value noise in green for the larger drifts.
    const img = tile.getImageData(0,0,w,w);
    const noise = Float32Array.from({length:64},rand);
    for (let y=0; y<w; y++) for (let x=0; x<w; x++) {
      const i = x>>6, j = y>>6, next = (i+1)%8;
      const a = smooth(0,64,x%64), b = smooth(0,64,y%64);
      const row = j*8, below = (row+8)%64;
      img.data[(y*w+x)*4+1] = 255*((1-b)*((1-a)*noise[row+i]+a*noise[row+next])
        + b*((1-a)*noise[below+i]+a*noise[below+next]));
    }
    tile.putImageData(img,0,0);
    return tile;
  }

  // Sample the visible ground in world space. Favor the near bank without
  // losing the smaller, more widely scattered blooms under the mountains.
  function roseBed(mobile) {
    const rand = randomStream(731), position = [], seed = [];
    const count = mobile ? 30 : 32, per = mobile ? 59 : 154;
    const reach = mobile ? 6.1 : 3.6;
    function site() {
      let x, z, r;
      do {
        z = reach-(reach+13)*pow(rand(),1.7);
        x = (2*rand()-1)*(mobile ? 3.25-.18*z : 8.2-.57*z);
        r = sqrt(x*x+z*z);
      } while (r<2.3 || r>13.5);
      return [x,z];
    }
    for (let j=0; j<count; j++) {
      const [x,z] = site(), width = .34+.72*rand();
      const tilt = rand()-.5, shade = rand();
      for (let i=0; i<per;) {
        const dx = (rand()+rand()+rand()-1.5)*width;
        const dz = (rand()+rand()+rand()-1.5)*width+tilt*dx;
        const radius = Math.hypot(x+dx,z+dz);
        if (radius<2.25 || radius>13.5) continue;
        i++;
        const high = Math.exp(-2.4*(dx*dx+dz*dz)/(width*width));
        position.push(x+dx,-3.12+.12*rand()+.17*high*shade,z+dz);
        seed.push(high*(.48+.52*shade),rand(),rand());
      }
    }
    for (let j=0; j<(mobile ? 250 : 712); j++) {
      const [x,z] = site();
      position.push(x,-3.1,z);
      seed.push(-1,rand(),rand());
    }
    return {position,seed};
  }

  const quad = `
    varying vec2 screen;
    void main() {
      screen = .5+.5*position.xy;
      gl_Position = vec4(position.xy,1.,1.);
    }`;
  const environment = `
    varying vec2 screen;
    uniform sampler2D mountains, velvet;
    uniform float t, aspect, center, distanceToTree, flash, mist, crown, pulse;
    uniform vec2 aim;
    uniform float yaw, lift, breath;
    void main() {
      // Invert the camera's off-axis projection, including the opening reframe.
      vec2 p = vec2((screen.x-center)*aspect,screen.y-.5-lift);
      vec2 ray = p*.808052;
      float depth = (3.12+aim.y*distanceToTree)/max(.001,aim.y-ray.y*aim.x);
      vec2 local = vec2(ray.x*depth,aim.x*distanceToTree-depth*(aim.x+ray.y*aim.y));
      vec2 lake = mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*local;

      // Anchor the haze to the far bank (z = -10.5 in the orbit frame).
      float bank = (10.5*aim.y-3.12*aim.x)/(distanceToTree+10.5*aim.x+3.12*aim.y);
      float y = p.y-bank/.808052+.34;
      float az = p.x/aspect;
      vec3 sky = mix(vec3(.014,.024,.052),vec3(.004,.006,.016),smoothstep(.5,1.,y));
      sky += vec3(.008,.015,.032)*(1.-smoothstep(.33,.59,y));
      float fog = y-.42-.034*sin(az*11.+.1*t);
      sky += vec3(.014,.022,.038)*exp(-63.*fog*fog);
      vec2 uv = vec2(.5+az*min(.84,.51+.39*aspect)-.18*yaw,
        (y-.287)/(.145+.147*min(1.,aspect)));
      vec4 rock = texture2D(mountains,clamp(uv,.001,.999));
      sky = mix(sky,rock.rgb*.82,rock.a*smoothstep(.26,.355,y));
      sky += vec3(.020,.030,.048)*exp(-340.*(y-.33)*(y-.33));

      float r = length(lake);
      float dr = max(.001,fwidth(r));
      if (y<.45) {
        // World-space velvet, with low-frequency swells and smaller tufts
        // breaking up the repetition of the softened petal relief.
        vec2 uvBed = lake*vec2(.139,.092);
        float swell = texture2D(velvet,uvBed*.35+.3).g;
        vec2 tufts = texture2D(velvet,uvBed*2.87).rg;
        vec2 field = texture2D(velvet,uvBed+.021*vec2(tufts.g,swell)).rg;
        float pile = .46*field.g+.31*swell+.23*tufts.g;
        float relief = smoothstep(.065,.78,.79*field.r+.21*tufts.r+.39*(pile-.5));
        vec3 wine = mix(vec3(.058,.005,.020),vec3(.19,.019,.074),smoothstep(0.,.57,relief));
        wine = mix(wine,vec3(.34,.046,.13),smoothstep(.45,1.,relief));
        float light = (.56*flash+.62*pulse+.32*mist+.21*crown)*exp(-.015*r*r);
        wine += vec3(.54,.126,.24)*light*(.19+.81*relief);
        vec3 ground = mix(vec3(.016,.006,.024),wine,smoothstep(2.18,3.23,r));
        ground += vec3(1.,.52,.81)*exp(-.14*r*r)*(.046+.31*flash+.12*mist);
        // The opening ripple travels on the same plane as the roses.
        float wake = smoothstep(1.2,1.38,t)*(1.-smoothstep(1.82,2.14,t));
        float rim = abs(r-3.13*max(0.,t-1.2));
        ground += vec3(1.,.68,.57)*wake*(.41*exp(-22.*rim)+.12*exp(-4.*rim));
        float echo = abs(r-5.1*max(0.,t-2.87));
        ground += vec3(.72,.78,1.)*exp(-15.*echo)*smoothstep(2.87,3.,t)
          *(1.-smoothstep(3.36,3.93,t));
        float stage = 1.-smoothstep(2.45,3.4,t);
        ground += vec3(.105,.052,.086)*stage*exp(-.63*r*r);
        vec2 contact = lake-vec2(0.,.27);
        ground *= 1.-.87*stage*exp(-1.6*dot(contact,contact));

        // Alternating pink/ice shock fronts still travel through the field.
        float ice = smoothstep(6.8,7.24,t)*(1.-smoothstep(9.8,11.2,t));
        float start = max(0.,t-6.8);
        float wave = start*(4.8-1.6*smoothstep(0.,5.,start));
        float ring = (r-wave)/1.44;
        float delta = abs(fract(ring+.5)-.5);
        float width = .016 + min(.045,dr*.61/1.44);
        float glints = pow(.5+.5*cos(lake.x*42.+lake.y*17.-t*6.),12.);
        float rings = ((.8+.48*glints)*exp(-delta*delta/(width*width))+.55*exp(-13.*delta))
          * (1.-smoothstep(wave,wave+.35,r))*(1.-smoothstep(5.6,12.,r));
        ground += mix(vec3(1.,.53,.85),vec3(.48,.8,1.),.5+.5*cos(3.14159*ring))*rings*ice;

        // Closest of seven circles: a pixel-width thread plus a dim bloom.
        float open = smoothstep(9.8,10.92,t);
        float band = clamp(floor((r-2.1)/.95+.5),0.,6.);
        float edge = abs(r-(2.1+.95*band));
        float line = 1.-smoothstep(.003,.003+1.18*dr,edge);
        float phase = 1.14*t-band*.73;
        float spark = pow(.5+.5*cos(dot(lake,vec2(3.,4.))+phase*2.),38.);
        float fade = (1.-.71*smoothstep(2.5,8.6,r))*(.92+.08*sin(phase));
        ground += open*fade*(vec3(1.,.79,.91)*line*(.84+.36*spark)
          +vec3(1.,.37,.65)*(.18+.18*spark)*exp(-10.*edge));
        ground += open*fade*vec3(.25,.037,.095)*relief*exp(-3.4*edge);
        ground += open*(vec3(1.,.91,.82)*.78*exp(-2.24*r*r)
          +vec3(1.,.47,.68)*.45*exp(-.39*r*r));
        // As the canopy solidifies it shades the pool of light below it.
        float shade = smoothstep(13.,15.65,t)*(1.-smoothstep(1.6,2.82,r));
        ground *= 1.-.92*shade;
        float fogBank = smoothstep(.249,.397,y+.034*(swell-.5));
        sky = mix(sky,ground,(1.-fogBank)*(1.-smoothstep(8.2,15.2,r)));
      }

      vec2 q = p*distanceToTree*.808052;
      vec2 star = q-vec2(0.,3.5);
      vec2 gift = q+vec2(0.,2.04);
      float lens = dot(q,q);
      sky += vec3(.93,.31,.62)*(flash*.47*exp(-.34*dot(gift,gift))
        + mist*.085*exp(-.15*lens) + crown*.54*exp(-.92*dot(star,star)));
      sky += vec3(.12,.16,.29)*(pulse+.09*mist+.052*crown)*exp(-.038*lens);
      sky += vec3(.85,.40,.64)*rock.a*(.03+.16*rock.r)
        *(.18*mist+.14*crown+.48*pulse+.30*flash)*exp(-.026*q.x*q.x);
      gl_FragColor = vec4(sky*(1.-.15*breath),1.);
    }`;

  const roseLight = `
    uniform float flash, pulse, mist, crown;
    float moonlight() { return .55*flash+.76*pulse+.32*mist+.27*crown; }`;
  const foreground = `
    varying vec2 screen;
    void main() {
      gl_FragColor = vec4(.105,.008,.047,.16*(1.-smoothstep(0.,.052,screen.y)));
    }`;

  const common = `
    uniform float t, pixels, boost, aspect, spread, breath, maxPoint;
    varying vec3 tint;
    varying float alpha, rays;
    const float TAU = 6.2831853;
    mat2 turn(float angle) {
      return mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    }
    void pointAt(vec3 p, float size, float weight, vec3 color, float star) {
      vec4 mv = modelViewMatrix*vec4(p,1.);
      gl_Position = projectionMatrix*mv;
      gl_PointSize = clamp(pixels*size/(-mv.z),1.,maxPoint);
      tint = color;
      alpha = weight;
      rays = star;
    }
  `;

  // Evaluate both the star and its delayed dust samples on one continuous path.
  const flight = `
    vec3 spiral(float h, float side) {
      float a = TAU*(side*3.65*h-.07)+(side<0. ? .5*TAU : 0.);
      float r = 2.61*(1.-h)*smoothstep(0.,.085,h);
      float y = -2.68+5.57*h+1.32*(1.-smoothstep(0.,.085,h));
      return vec3(r*cos(a),y,r*sin(a));
    }
    vec3 spirit(float time, float side) {
      if (time>=3.4) return spiral(smoothstep(3.4,6.4,time),side);
      float launch = smoothstep(2.,3.1,time);
      return vec3(0.,-2.04+.68*launch+.13*sin(3.14159*launch),0.);
    }
  `;
  const glow = `
    #ifdef WEATHER
      varying vec2 crystal;
      float snowflake(vec2 q, float rr) {
        // Fold a rotating crystal into one half-arm. Each twig rises at 60°.
        float a = abs(mod(atan(q.y,q.x+1e-6)+crystal.x,1.047198)-.523599);
        vec2 p = sqrt(rr)*vec2(cos(a),sin(a));
        float stem = length(vec2(max(0.,p.x-.88),p.y));
        float twig = min(abs((p.x-.36)*.866025-.5*p.y),
                         abs((p.x-.60)*.866025-.5*p.y));
        float d = min(stem,max(twig,p.y-.205));
        float w = crystal.y;
        float branches = 1.-smoothstep(.009,w,d);
        float hex = dot(p,vec2(.866025,.5));
        float core = 1.-smoothstep(.092,.11+w,hex);
        return max(core,branches)*(.91-.26*rr)+.34*exp(-4.6*rr)
          +.16*exp(-10.*d-1.8*rr);
      }
    #endif
    varying vec3 tint;
    varying float alpha, rays;
    void main() {
      vec2 q = gl_PointCoord*2.-1.;
      float rr = dot(q,q);
      float k = .72*exp(-8.*rr)+.34*exp(-2.8*rr);
      if (rays>0.) {
        vec2 a = abs(q), b = abs(q.x+vec2(q.y,-q.y))*.7071;
        float crossRay = exp(-14.*a.x-2.6*a.y)+exp(-14.*a.y-2.6*a.x);
        float diagonal = exp(-19.*min(b.x,b.y)-4.*max(b.x,b.y));
        k = mix(k,.05*exp(-5.*rr)+exp(-72.*rr)+.78*crossRay+.41*diagonal,smoothstep(0.,.37,rays));
      }
      #ifdef WEATHER
        else if (rays< -1.5) k = snowflake(q,rr);
        else if (rays<0.) k = exp(-4.8*rr);
      #endif
      float energy = alpha*k*(1.-smoothstep(.78,1.,rr));
      gl_FragColor = vec4(tint,energy);
    }`;

  const roses = common + roseLight + `
    attribute vec3 seed;
    void main() {
      vec3 p = position;
      float nearBank = smoothstep(-5.,5.,p.z);
      float haze = 1.-smoothstep(6.,14.,length(p.xz));
      float light = moonlight();
      float wind = sin(.81*t+p.x*1.3+p.z+seed.z*3.);
      if (seed.x<0.) {
        float age = fract(seed.y+t*(.043+.066*seed.z));
        p.x += .18*wind*age;
        p.y += age*(.59+1.72*seed.z);
        vec3 dust = mix(vec3(1.,.18,.39),vec3(1.,.71,.82),seed.z);
        float power = sin(age*3.14159)*(.37+.16*wind+.21*light);
        pointAt(p,(.019+.043*seed.y)*boost,power*haze*smoothstep(1.45,3.5,t),dust,0.);
      } else {
        p.y += .021*wind;
        float soft = seed.y*seed.y;
        float size = (.077+.245*soft)*(.66+.78*nearBank);
        float power = (.046+.068*seed.x)*(.6+.38*nearBank+.66*light);
        float tip = smoothstep(.12,.26,p.y+3.12);
        vec3 ruby = mix(vec3(.72,.053,.18),vec3(1.,.47,.63),tip*(.23+.77*light)*seed.z);
        pointAt(p,size*boost,power*(1.-.61*soft)*haze,ruby,0.);
      }
    }`;

  const snow = common + `
    uniform float dpr;
    varying vec2 crystal;
    attribute vec3 seed;
    void main() {
      float layer = min(position.z,3.);
      crystal = vec2(0.);
      float size = seed.x*seed.x;
      vec2 p = position.xy;
      float moving = step(.5,layer);
      p.y = fract(p.y-moving*t*(.014+layer*.012+.022*seed.z));
      p.x = fract(p.x+moving*(.024*sin(.6*t+seed.y*112.)+.013*t)/aspect);
      float flicker = .58+.4*sin(t*(1.+seed.x)+seed.y*335.);
      float diameter = .018+.054*size;
      float power;
      float star = step(.95,size);
      if (layer<.5) power = .72*flicker*smoothstep(.46,.65,(p.y-.5)*1.11+.5);
      else if (layer<1.5) power = .38+.35*flicker;
      else if (layer<2.5) {
        diameter = .052+.106*size;
        power = .53+.4*flicker;
      } else {
        star = position.z>3.5 ? -1. : -2.;
        power = star< -1.5 ? .39+.32*seed.y-.14*size : .06+.07*seed.y;
      }
      gl_Position = vec4((p-.5)*2.22,layer<1.5?.99:-.9,1.);
      gl_PointSize = clamp(diameter*pixels/12.*boost,1.,36.);
      tint = mix(vec3(.66,.81,1.),vec3(1.,.96,1.),seed.y);
      if (star< -1.5) {
        float span = 14.+36.*size*min(1.,.42+.45*aspect);
        gl_PointSize = min(span*dpr,maxPoint);
        crystal = vec2(TAU*seed.y+t*(.54*seed.z-.27),1.72/span+.039*size);
        tint = mix(vec3(.73,.88,1.),vec3(1.,.88,.93),seed.z);
      } else if (star<0.) {
        gl_PointSize = min((12.+22.*size)*dpr,maxPoint);
        tint = mix(vec3(1.,.62,.8),vec3(1.,.97,.88),seed.z);
      }
      alpha = power*(1.-.15*breath)*mix(1.,.11+.89*smoothstep(2.,5.6,t),moving);
      rays = star;
    }`;

  // One immutable target per particle. Only the vertex shader advances time.
  const morph = common + flight + `
    attribute vec3 shard, galaxy, seed;
    attribute vec2 fiber;
    void main() {
      float h = seed.x;
      float head = smoothstep(3.4,6.4,t);
      float rise = smoothstep(h-.02,h+.02,head*1.025)*smoothstep(3.4,3.68,t);
      float fold = smoothstep(13.+.75*h,15.65+.55*h,t);
      float bloom = smoothstep(7.98,9.84,t-.26*seed.z);
      vec3 p = position;
      if (fold<1.) {
        float split = smoothstep(6.8,8.78,t-.08*seed.y);
        float kick = 1.-pow(1.-split,4.);
        vec3 trace = spiral(h,seed.y<.5 ? 1. : -1.)+.018*shard;
        p = mix(trace,position,smoothstep(h,h+.16,head*1.16));
        p.xz *= 1.-.06*breath;
        p = mix(p,shard,kick);
        p.y += 1.1*sin(kick*3.14159);
        p.xz = turn(.45*split)*p.xz;
        p.x *= mix(1.,spread,kick);
        float a = galaxy.y+t*.24;
        vec3 disk = vec3(galaxy.x*cos(a),galaxy.z,galaxy.x*sin(a));
        disk.yz = turn(radians(24.))*disk.yz;
        disk *= mix(.065,1.,spread);
        p = mix(p,disk,bloom);
        // The core seats first; the branches unfurl after a tighter vortex.
        #ifdef CORE
          float gather = 1.-(1.-fold)*(1.-fold);
        #else
          float gather = fold*fold*(3.-2.*fold);
        #endif
        // Draw the arms into a rising funnel before releasing each skirt.
        float funnel = smoothstep(13.,14.75,t)*4.*gather*(1.-gather);
        p.xz *= 1.-funnel*(.9-.78*h);
        p.y = mix(p.y,-2.45+5.54*h+.28*disk.y,funnel);
        p.xz = turn((5.+galaxy.x)*gather)*p.xz;
        p = mix(p,position,gather);
        p.xz = turn(6.*gather*(1.-gather))*p.xz;
      }

      vec3 ice = mix(vec3(.57,.80,1.),vec3(1.,.65,.84),smoothstep(.38,.62,seed.y));
      ice = mix(ice,vec3(.97,.98,1.),seed.z*.48);
      vec3 arm = mix(vec3(1.,.93,.79),vec3(1.,.69,.87),smoothstep(.35,1.8,galaxy.x));
      arm = mix(arm,vec3(1.,.30,.62),smoothstep(1.6,3.7,galaxy.x));
      arm = mix(arm,vec3(.58,.76,1.),smoothstep(3.6,5.35,galaxy.x));
      vec3 color = mix(ice,arm,bloom);
      float size, weight, star = 0.;
      vec3 solid;
      vec3 worldPos = mat3(modelViewMatrix)*position;
      #ifdef FROST
        float blink = pow(.5+.5*sin(seed.y*583.+t*(3.4+1.8*seed.z)),9.);
        float wake = smoothstep(h,h+.05,1.06*smoothstep(16.4,19.4,t));
        float sparkle = mix(1.,wake,fold);
        star = step(.88,seed.z)*smoothstep(.57,1.,blink)*sparkle;
        solid = mix(vec3(1.,.94,.86),vec3(1.,.82,.92),step(.5,seed.y));
        weight = mix(.16+.24*seed.z*sparkle,.72,star);
        size = mix(1.6+1.8*seed.z,7.+6.*seed.y,star);
      #else
        float ao = mix(.28,1.,smoothstep(.18,.90,fiber.x));
        float topLight = smoothstep(-.85,.85,fiber.y);
        vec3 N = normalize(vec3(worldPos.x,.35+.45*fiber.y,worldPos.z));
        vec3 L = normalize(vec3(-.42,.68,.60));
        float diff = clamp(dot(N,L)*.5+.5,0.,1.);
        float rim = pow(max(0.,1.-max(0.,N.z)),2.4)*.18;
        float face = smoothstep(-.75,.9,worldPos.z);
        float bulk = pow(seed.y,.29+.48*h);
        #ifdef CORE
          solid = mix(vec3(.24,.045,.13),vec3(.42,.09,.23),ao*(.64*diff+.36*topLight));
          size = 6.5+6.*(.74*bulk+.26*(1.-h));
          weight = .76+.16*seed.z;
        #else
          // Shadow under the next skirt, broken up by the scalloped tips.
          float tier = .5+.5*cos(TAU*(position.y+2.29)/.403);
          float key = ao*(.44*diff+.56*topLight)*(.53+.70*tier);
          solid = mix(vec3(.56,.15,.33),vec3(.86,.39,.58),smoothstep(.18,.55,key));
          solid = mix(solid,vec3(.95,.60,.76),smoothstep(.44,.68,key));
          solid = mix(solid,vec3(.98,.80,.88),smoothstep(.56,.81,key));
          solid = mix(solid,vec3(1.,.93,.96),smoothstep(.88,.98,key)*step(.8,seed.z));
          size = mix(4.5+3.7*bulk,3.+3.2*bulk,smoothstep(.68,.96,fiber.x));
          if (fiber.x>.95 && fiber.y<-.36) size = 2.2+2.4*seed.y;
          weight = .62+.24*(.74*face+.26*seed.z);
        #endif
        solid = mix(solid,vec3(.52,.59,.95),rim);
        size *= mix(.70,1.,fold);
        weight = mix(.34+.18*seed.z,weight,fold);
      #endif
      #ifndef CORE
        // Attenuate far-side flecks seen through the dense inner trunk.
        float cover = 1.-smoothstep(.42,.84,abs(worldPos.x)/max(.14,1.28-.46*worldPos.y));
        rise *= 1.-fold*cover*(1.-smoothstep(-.5,0.,worldPos.z));
      #endif
      color = mix(color,solid,fold)*(1.-.15*breath);
      pointAt(p,size*(9.64/1080.)*boost,rise*weight,color,star);
      if (rise==0.) gl_Position = vec4(2.,2.,2.,1.);
    }`;

  const velvetPoint = `
    varying vec3 tint;
    varying float alpha, rays;
    void main() {
      vec2 q = abs(gl_PointCoord*2.-1.);
      float r = length(q);
      #ifdef CORE
        float disc = 1.-smoothstep(.45,.96,r);
      #elif defined(BODY)
        float disc = (1.-smoothstep(.38,.94,r))*(.90+.10*(1.-r*r));
      #else
        float crossRay = exp(-22.*min(q.x,q.y)-2.7*max(q.x,q.y));
        float disc = mix(exp(-4.*r*r),min(1.,exp(-32.*r*r)+crossRay),rays);
        disc *= 1.-smoothstep(.78,1.,r);
      #endif
      gl_FragColor = vec4(tint,alpha*disc);
    }`;

  const helix = `
    vec3 ribbonAt(float h) {
      float a = h*TAU*3.38+.56;
      float radius = 2.66*(1.-h)+.117;
      return vec3(radius*cos(a),-2.49+5.28*h,radius*sin(a));
    }`;
  const effects = common + flight + helix + `
    uniform vec3 lidCenter;
    attribute vec3 seed;
    void main() {
      float h = seed.x;
      float twinkle = pow(.5+.5*cos(t*4.7+seed.y*100.),4.);
      float star = step(.88,seed.z)*twinkle;
      vec3 gold = vec3(1.,.93,.78);
      vec3 blush = vec3(1.,.33,.62);
      #ifdef HEART
        float open = smoothstep(19.4,19.83,t-.07*seed.z);
        float beat = pow(.5+.5*sin(t*5.),4.);
        vec3 p = position;
        float edge = step(.45,seed.y);
        float fade = 1.;
        if (seed.y<.09) {
          float a = h*TAU+t*.81;
          p = vec3(.92*cos(a),.21*sin(a)+.15*cos(a),.7*sin(a));
        } else if (seed.y<.19) {
          float age = fract(seed.z+.26*t);
          p *= 1.+.72*age;
          p.y += .46*age;
          fade = sin(age*3.14159);
        }
        p *= open*(1.+.082*beat);
        p.y += 2.75+.64*open;
        p.xz = turn(6.28*(1.-open)*(1.-open))*p.xz;
        vec3 color = mix(vec3(1.,.10,.39),vec3(1.,.84,.95),edge*seed.z);
        if (seed.y>=.19 && seed.y<.45) {
          // Ruby interior under the two sparkling contours.
          float light = .65+.35*smoothstep(-.42,.45,p.y-3.39-p.x*.45);
          pointAt(p,.125*boost,.38*open*light,vec3(.78,.018,.15),0.);
        } else {
          pointAt(p,(.029+.024*edge+.114*star)*boost,
            fade*open*(.19+.21*edge+.07*beat+.25*star),color,star);
        }
      #else
        vec3 p, color;
        float weight;
        float size = .029+.046*seed.y+.14*star;
        if (t<6.8) {
          if (seed.z<.20) {
            float fade = smoothstep(2.08,3.4,t);
            float a = TAU*h+fade*3.8;
            float r = (.73+.22*seed.y+.075*position.x*fade)*(1.-.71*fade);
            float rise = (.38+1.24*fade)*(seed.y-.36)+.11*position.y*fade;
            p = lidCenter+vec3(r*cos(a),rise,r*sin(a));
            weight = .49*sin(3.14159*fade);
            color = mix(blush,gold,seed.y);
          } else if (seed.z<.40) {
            float age = fract(h+t*(.42+.37*seed.y)+seed.z);
            float settle = smoothstep(2.38,3.4,t);
            p = position*(.14+.067*age)*(1.-.46*settle);
            p.y = -2.04-.83*settle+age*(.51+1.15*seed.y);
            weight = .41*sin(3.14159*age)*smoothstep(1.2,1.88,t)*(1.-settle);
            size *= .68;
            color = mix(vec3(1.,.57,.23),gold,seed.y);
          } else {
            float side = seed.z<.7 ? 1. : -1.;
            float age = fract(h+t*1.15+.78*seed.z);
            float past = t-age*(side>0. ? .32 : .51);
            p = spirit(past,side)+position*(.009+.052*age*age);
            p.y -= age*age*(side>0. ? .15 : .54);
            color = side>0. ? vec3(.87,.96,1.) : vec3(1.,.43,.75);
            weight = (.23+.19*star)*(1.-age)*smoothstep(2.,2.36,past);
            size *= .83+.52*star;
          }
          weight *= 1.-smoothstep(6.45,6.8,t);
        } else if (t<16.4) {
          // Consecutive samples share a direction and lag along the shock front.
          float age = max(0.,t-6.8-.09*seed.z);
          float z = 2.*seed.y-1.;
          vec2 dir = vec2(cos(TAU*h),sin(TAU*h))*sqrt(max(0.,1.-z*z));
          p = vec3(dir,z)*(6.35*(1.-exp(-1.89*age)));
          p.x *= spread;
          p.y -= .31*age*age;
          color = mix(vec3(.52,.79,1.),vec3(1.,.71,.88),seed.z);
          weight = .89*smoothstep(0.,.1,age)*(1.-smoothstep(.72,2.94,age));
        } else {
          float path = fract(h+.046*t+.018*seed.z);
          float head = smoothstep(16.4,19.4,t)*1.035;
          p = ribbonAt(path)+position*.036;
          float front = smoothstep(-.38,.34,(modelViewMatrix*vec4(p,1.)).z+length(cameraPosition));
          weight = .85*smoothstep(0.,.024,head-path)*(.068+.26*twinkle)*(.055+.945*front);
          weight *= smoothstep(0.,.06,path)*(1.-smoothstep(.94,1.,path));
          color = mix(blush,gold,seed.z);
          size *= .61;
        }
        pointAt(p,size*boost,weight,color,star);
      #endif
    }`;

  // One continuous strip per helix. Interpolate across its width for a
  // white filament, translucent folds and a diffused pink border.
  const trail = common + flight + helix + `
    varying vec2 ribbonUV;
    varying float front;
    void main() {
      float h = position.x, side = position.y;
      #ifdef SECONDARY
        vec3 p = spiral(h,-1.);
      #else
        vec3 p = spiral(h,1.);
      #endif
      #ifdef RIBBON
        p = ribbonAt(h);
        p.y += side*(.42-.19*h);
      #else
        p.xz *= 1.-.06*breath;
        p.y += side*.28;
      #endif
      ribbonUV = position.xy;
      vec4 mv = modelViewMatrix*vec4(p,1.);
      front = -mv.z;
      gl_Position = projectionMatrix*mv;
    }`;
  const silk = `
    uniform float t, distanceToTree;
    varying vec2 ribbonUV;
    varying float front;
    void main() {
      float h = ribbonUV.x, d = abs(ribbonUV.y);
      float face = smoothstep(-.46,.24,distanceToTree-front);
      #ifdef RIBBON
        float progress = smoothstep(16.4,19.4,t)*1.035-h;
        float thread = ribbonUV.y-.59-.21*sin(55.*h-1.66*t);
        float light = .29*exp(-d*d*8.)+.57*exp(-1350.*(d-.21)*(d-.21))+.81*exp(-d*d*96.);
        vec3 col = mix(vec3(1.,.21,.55),vec3(1.,.83,.94),exp(-d*d*64.));
        float twin = exp(-450.*thread*thread);
        col = mix(col,vec3(1.,.95,.8),twin);
        light = .85*(light+.88*twin+.65*exp(-35.*abs(progress)-7.*d*d))*(.78+.22*cos(h*143.-t*3.))*(.08+.92*face);
      #else
        float progress = smoothstep(3.4,6.4,t)-h;
        float twist = ribbonUV.y-.74*sin(78.*h-2.*t);
        float light = .37*exp(-d*d*6.)+exp(-d*d*69.)+1.21*exp(-288.*twist*twist);
        light *= (.4+.74*exp(-4.*max(0.,progress)))*(.54+.46*face);
        light *= (.32+.64*exp(-8.*abs(progress)))*(1.-smoothstep(6.4,6.86,t));
        #ifdef SECONDARY
          vec3 col = mix(vec3(.61,.82,1.),vec3(1.,.39,.72),exp(-d*d*26.));
        #else
          vec3 col = vec3(.85,.95,1.);
        #endif
      #endif
      float ends = smoothstep(0.,.06,h)*(1.-smoothstep(.94,1.,h));
      gl_FragColor = vec4(col,light*ends*smoothstep(-.001,.016,progress));
    }`;

  // Light sprites are quads, not hardware-size-limited point sprites.
  const beacon = common + flight + `
    uniform float flash;
    varying float kind;
    varying vec2 local;
    varying float strength;
    void main() {
      vec2 p = position.xy;
      local = p;
      kind = position.z;
      float settle = smoothstep(2.38,3.4,t);
      vec3 at = vec3(0.,-2.04-.83*settle,0.);
      float size = 1.36-.67*settle;
      strength = .42*flash+.29*smoothstep(1.2,2.,t)*(1.-settle);
      if (position.z==1. || position.z==4.) {
        at = spirit(t,position.z==1. ? 1. : -1.);
        strength = smoothstep(2.,2.41,t)*(1.-smoothstep(6.8,7.08,t));
        float split = smoothstep(3.4,3.86,t)*(1.-smoothstep(6.12,6.4,t));
        strength *= .52+.39*split+.44*breath;
        size = .74+.58*smoothstep(2.4,3.8,t)+.78*breath;
      } else if (position.z==2.) {
        at.y = 3.39;
        strength = smoothstep(19.48,19.99,t)*(.39+.13*sin(t*5.));
        size = 1.63+.24*sin(5.*t);
      } else if (position.z==3.) {
        strength = smoothstep(8.32,9.85,t)*(1.-smoothstep(13.,14.75,t));
        at.y = 0.;
        size = 3.18;
      } else if (position.z==5.) {
        at.y = 0.;
        size = 5.6;
        strength = 1.46*smoothstep(6.8,6.86,t)*(1.-smoothstep(6.89,7.25,t));
      } else if (position.z==6.) {
        at.y = 3.12;
        size = 1.18;
        strength = smoothstep(19.4,19.55,t)*(1.-smoothstep(19.62,19.98,t));
      }
      vec4 mv = modelViewMatrix*vec4(at,1.);
      mv.xy += p*size;
      gl_Position = projectionMatrix*mv;
      if (strength<=0.) gl_Position = vec4(2.,2.,2.,1.);
    }`;
  const radiance = `
    varying vec2 local;
    varying float strength, kind;
    uniform float t;
    void main() {
      float r = length(local);
      float crossRay = exp(-36.*min(abs(local.x),abs(local.y)));
      float core = exp(-192.*r*r)*2.1+crossRay*exp(-2.6*r)*1.68;
      vec3 light = vec3(1.,.956,.89)*core+vec3(1.,.32,.61)*.63*exp(-5.1*r*r);
      if (kind==1. || kind==4.) {
        vec3 hue = kind==1. ? vec3(.43,.82,1.) : vec3(1.,.29,.63);
        light = mix(hue,vec3(1.),.53)*core+hue*.74*exp(-6.8*r*r);
      } else if (kind==2.) {
        float age = fract(t*.79577+.25);
        light *= .68;
        light += vec3(1.,.51,.72)*.32*sin(age*3.14159)*exp(-38.*abs(r-.17-.52*age));
      } else if (kind==6.) {
        light = vec3(1.,.43,.71)*(1.7*exp(-32.*abs(local.x))+.63*exp(-13.*r*r));
      } else if (kind==0.) {
        light = vec3(1.,.52,.62)*exp(-3.7*r*r);
      }
      gl_FragColor = vec4(light,strength*max(0.,1.-r));
    }`;

  function heartPrint() {
    const c = paper(512);
    c.fillStyle = '#fff9fc';
    c.fillRect(0,0,512,512);
    for (let i=0; i<=6; i++) for (let j=0; j<5; j++) {
      c.save();
      c.translate((i+(j%2 ? .5 : 0))*512/6,(j+.5)*512/5);
      c.rotate(sin(i*27+j)*.27);
      c.fillStyle = (i+j)%3 ? '#ff84b9' : '#ffacce';
      c.beginPath();
      c.moveTo(0,22);
      c.bezierCurveTo(-47,-9,-14,-32,0,-13);
      c.bezierCurveTo(14,-32,47,-9,0,22);
      c.fill();
      c.restore();
    }
    return c;
  }

  // Extrude a broad, curved satin band along each loop of the bow.
  function bow(T, side) {
    const geo = new T.PlaneGeometry(1,1,64,8);
    const p = geo.attributes.position;
    for (let i=0; i<p.count; i++) {
      const a = (p.getX(i)+.5)*tau, v = p.getY(i);
      const x = .63*(1-cos(a));
      const y = .39*sin(a)+x*.45;
      p.setXYZ(i,side*(x+.075),.354+y+.06*cos(v*PI),v*(.42+.21*x)+.1*sin(a));
    }
    geo.computeVertexNormals();
    return geo;
  }

  function present(T, root, texture, uniforms) {
    const gift = new T.Group(), body = new T.Group(), lid = new T.Group();
    root.add(gift); gift.add(body,lid);
    const pattern = texture(heartPrint());
    pattern.colorSpace = T.SRGBColorSpace;
    pattern.wrapT = T.RepeatWrapping;
    const band = pattern.clone();
    band.repeat.y = .22;
    band.needsUpdate = true;
    const cube = new T.BoxGeometry();
    function satin(color, map=null) {
      return new T.MeshPhongMaterial({color,map,shininess:46,specular:0xffcfeb,
        side:T.DoubleSide,transparent:true,forceSinglePass:true});
    }
    function panel(group,material,w,h,d,x=0,y=0,z=0) {
      const part = new T.Mesh(cube,material);
      part.scale.set(w,h,d);
      part.position.set(x,y,z);
      group.add(part);
      return part;
    }
    // Four wrapped walls leave the mouth open when the lid departs.
    const paperSide = satin(0xfffafd,pattern), strap = satin(0xff579f);
    for (const side of [-1,1]) {
      panel(body,paperSide,2.62,1.97,.068,0,0,side*1.276);
      panel(body,strap,.426,1.98,.094,0,0,side*1.276);
      panel(body,paperSide,2.484,1.97,.068,side*1.276).rotation.y = PI/2;
      panel(body,strap,.426,1.98,.094,side*1.276).rotation.y = PI/2;
    }
    const lining = satin(0xff80b2);
    panel(body,lining,2.5,.06,2.5,0,.74);
    const silk = satin(0xff579f);
    const lidPaper = satin(0xfffafd,band);
    panel(lid,lidPaper,2.78,.456,2.78);
    panel(lid,silk,.426,.474,2.804);
    panel(lid,silk,2.804,.48,.426);
    const seam = new T.Mesh(cube,new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,
      vertexShader:`
        varying float y;
        void main() {
          y = position.y;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying float y;
        uniform float t;
        void main() {
          float charge = smoothstep(1.2,1.93,t);
          float open = smoothstep(2.,2.5,t);
          float glow = exp(-12.*abs(y))+.33*exp(-22.*y*y);
          float energy = .11+.054*sin(5.*t)+charge*(.71-.45*open);
          gl_FragColor = vec4(1.,.72,.43,glow*energy*(1.-smoothstep(2.38,3.4,t)));
        }`
    }));
    seam.position.y = .985;
    seam.scale.set(2.81,.62,2.81);
    seam.renderOrder = 1;
    body.add(seam);
    for (const side of [-1,1]) lid.add(new T.Mesh(bow(T,side),silk));
    const knot = new T.Mesh(new T.SphereGeometry(.27,24,16),silk);
    knot.position.y = .39;
    knot.scale.set(1,.9,1.28);
    lid.add(knot);
    root.add(new T.HemisphereLight(0xffeff9,0xd7aaca,1.68));
    const key = new T.DirectionalLight(0xfff3ee,2.12);
    key.position.set(-4,6,5);
    root.add(key);
    uniforms.lidCenter = {value:new T.Vector3()};
    gift.rotation.y = -.45;
    const scale = .64*.82;
    lid.scale.setScalar(scale);
    silk.emissive.setHex(0xff9854);
    lining.emissive.setHex(0xffab97);
    strap.emissive.setHex(0xff8052);
    return t => {
      gift.visible = t<3.4;
      if (!gift.visible) return;
      const charge = smooth(1.2,1.96,t);
      const shake = charge*(1-smooth(2,2.17,t));
      const settle = smooth(2.38,3.4,t);
      gift.position.y = -2.56;
      body.position.y = -.83*settle;
      body.scale.setScalar(scale*(1-.35*settle));
      const warm = .062+.035*sin(5*t)+.38*charge;
      lining.emissiveIntensity = warm*2;
      strap.emissiveIntensity = warm;
      paperSide.color.setScalar(.34+.29*charge);
      paperSide.opacity = strap.opacity = lining.opacity = 1-settle;

      const fly = smooth(2,3.35,t), vanish = smooth(2.16,3.24,t);
      lid.visible = vanish<1;
      lid.position.set(0,1.214*scale+.08*charge+1.6*fly+.013*shake*sin(74*t),0);
      lid.getWorldPosition(uniforms.lidCenter.value);
      lid.rotation.set(0,3.8*fly,.009*shake*sin(61*t));
      silk.emissiveIntensity = warm+vanish;
      lidPaper.color.copy(paperSide.color);
      lidPaper.emissive.setRGB(vanish,.5*vanish,.32*vanish);
      silk.opacity = lidPaper.opacity = 1-vanish;
    };
  }

  // Thirteen overlapping skirts. Ornaments use the same scalloped ridges.
  function plume(layer, a, u, barb) {
    const h = layer/13;
    const fold = cos((15-layer)*a+layer*2.1);
    const radius = 2.52*(1-h);
    const r = radius*(.22+.78*(1-pow(1-u,2.1)))*(.941+.10*fold);
    const angle = a+(.062+.02*fold)*sin(PI*u)+barb*(.039+.062*h)*u;
    const y = -2.42+layer*.403 + (.65-.16*h)*pow(1-u,1.35)
      - (.084*fold+.019*sin(23*a)+.04*barb)*u*u + .048*sin(u*PI);
    return [r*cos(angle), y, r*sin(angle)];
  }

  function particles(mobile, kind) {
    const core = kind==='CORE', frost = kind==='FROST';
    const rand = randomStream(core ? 387 : frost ? 149 : 735);
    const count = core ? (mobile ? 2800 : 6800) :
      frost ? (mobile ? 2000 : 4800) : (mobile ? 7600 : 19200);
    const points = [];
    function add(x,y,z,ratio,localY) {
      points.push({x,y,z,r2:x*x+z*z,ratio,localY});
    }
    if (core) {
      for (let i=0; i<count; i++) {
        const h = 1-pow(rand(),.56), radius = 2.48*(1-.96*h);
        const a = tau*rand(), ratio = .08+.66*pow(rand(),.58);
        const r = radius*ratio, localY = sin(h*13*tau);
        const y = -2.48+5.28*h+.14*localY*r/max(.2,radius);
        add(r*cos(a),y,r*sin(a),ratio,localY);
      }
    } else {
      // Round cumulative quotas, not each branch, so both budgets are exact.
      // Lower boughs cover more projected area, especially at the near edge.
      const quota = layer => .45+pow(1-layer/13,2);
      let total = 0, used = 0;
      for (let l=0; l<13; l++) total += (58-4*l)*quota(l);
      for (let layer=0; layer<13; layer++) {
        const branches = 58-4*layer, h = layer/13;
        for (let j=0; j<branches; j++) {
          used += quota(layer);
          const samples = Math.round(used*count/total)-points.length;
          const a = (j+rand()*.46)*tau/branches+2.4*layer;
          const barb = 2*rand()-1;
          for (let i=0; i<samples; i++) {
            const halo = frost && points.length%4===0;
            const u = halo ? 1 : frost ? .64+.36*rand() : pow((i+rand())/samples,.72);
            const [x,y,z] = plume(layer,a,u,barb);
            const lateral = (rand()+rand()-1)*(.13+.16*(1-h))*(.35+.65*u);
            const localY = frost && !halo ? .15+.85*rand() : rand()+rand()-1;
            const vertical = localY*(.10+.11*(1-.5*h))*(.4+.6*u);
            const extra = halo ? .04+.12*rand() : 0;
            const px = x+extra*cos(a)-lateral*sin(a), pz = z+extra*sin(a)+lateral*cos(a);
            add(px,y+vertical,pz,Math.hypot(px,pz)/(2.52*(1-h)),localY);
          }
        }
      }
    }
    if (!frost) points.sort((a,b)=>a.r2-b.r2);
    const position = [], shard = [], galaxy = [], seed = [], fiber = [];
    for (let i=0; i<count; i++) {
      const {x,y,z,ratio,localY} = points[i];
      position.push(x,y,z);
      fiber.push(ratio,localY);
      const h = min(1,max(0,(y+2.48)/5.28));
      // A coprime stride stratifies the 12% star candidates across all tiers.
      seed.push(h,rand(),frost ? ((i*977)%count+rand())/count : rand());
      const b = rand()*tau;
      const r = (2.4+rand()*3.65)*(.77+.23*cos(b*16));
      shard.push(r*cos(b),r*.73*sin(b)+.46,(rand()-.5)*6);
      const lone = rand()<.19;
      const rho = pow(rand(),.65)*(lone ? 6.42 : 5.6);
      const arm = floor(rand()*4)*tau/4+rho*.83;
      galaxy.push(rho,arm+(rand()-.5)*(lone ? tau : .37),
        (rand()+rand()-1)*(.27+.091*rho)*(lone ? 3.2 : .63));
    }
    return {position,shard,galaxy,seed,fiber};
  }

  function sparks(mobile,heart) {
    const rand = randomStream(129), position = [], seed = [];
    const count = heart ? (mobile ? 2000 : 5400) : (mobile ? 2250 : 6750);
    let azimuth, latitude;
    for (let i=0; i<count; i++) {
      if (heart) {
        const h = i/count, a = tau*h, w = rand();
        seed.push(h,w,rand());
        const r = .039*(w>.72 ? 1+.055*rand() : w>.45 ? .88+.052*rand() :
          w<.19 ? 1 : sqrt(rand()));
        position.push(16*r*pow(sin(a),3),
          r*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a)+2),(rand()-.5)*.23);
      } else {
        if (i%5===0) { azimuth = rand(); latitude = rand(); }
        seed.push(azimuth,latitude,(i%5+rand())/5);
        const a = rand()*tau, r = sqrt(rand())*4.39;
        position.push(r*cos(a),rand()*5.68-1.43,r*sin(a));
      }
    }
    return {position,seed};
  }

  function weatherData(mobile, background) {
    const rand = randomStream(background ? 119 : 193), position = [], seed = [];
    const counts = mobile ? [840,510,270,40] : [2420,1390,720,110];
    counts.forEach((count,layer) => {
      if ((layer<2)!==background) return;
      for (let i=0; i<count; i++) {
        // The nearest layer pairs 83/30 crystals with 27/10 diffuse lights.
        const bokeh = layer===3 && i>=Math.round(count*.75);
        position.push(rand(),rand(),bokeh ? 4 : layer);
        seed.push(rand(),rand(),rand());
      }
    });
    return {position,seed};
  }

  const jewelVertex = `
    varying vec3 n, v, local;
    varying float id;
    attribute float phase;
    uniform float t;
    void main() {
      float f = smoothstep(0.,.57,t-16.4-phase*3.);
      float side = (modelViewMatrix*instanceMatrix[3]).z+length(cameraPosition);
      float s = f*(1.+.27*sin(3.14159*f))*smoothstep(-.24,.26,side);
      local = position;
      id = phase;
      vec4 mv = modelViewMatrix*instanceMatrix*vec4(position*s,1.);
      v = -mv.xyz;
      n = normalize(normalMatrix*mat3(instanceMatrix)*normal);
      gl_Position = projectionMatrix*mv;
      if (s<=0.) gl_Position = vec4(2.,2.,2.,1.);
    }`;
  const jewelFragment = `
    varying vec3 n, v, local;
    varying float id;
    uniform float t;
    void main() {
      vec3 normalV = normalize(n);
      vec3 light = normalize(vec3(-.54,.83,.65));
      float spec = max(0.,dot(normalV,normalize(light+normalize(v))));
      float rim = max(0.,1.-abs(dot(normalV,normalize(v))));
      vec3 base = vec3(.76,.014,.14);
      #ifdef PACKAGE
        vec3 box = abs(local);
        bool stripe = min(box.x,min(box.y,box.z))<.087;
        bool red = fract(id*48.)>.47;
        if (red && stripe) base=vec3(1.,.72,.37);
        if (!red && !stripe) base=vec3(1.,.95,.98);
      #else
        if (local.y>.925) base = vec3(1.,.74,.4);
      #endif
      vec3 c = base*(.74+.41*dot(normalV,light)) + vec3(.43,.18,.21)*pow(rim,3.);
      c += vec3(1.,.91,.94)*(pow(spec,66.)+.19*pow(spec,9.))*(.86+.27*sin(t*3.+id*57.));
      gl_FragColor = vec4(c,1.);
    }`;

  function ornaments(T, tree, uniforms, mobile, boxes, halos) {
    const rand = randomStream(boxes ? 621 : 25);
    const slots = mobile ? [5,5,4,4,3,3,2,1,1,1,1] : [10,9,8,7,6,5,4,3,2,2,1];
    const packages = mobile ? [2,1,1,1,1,1,1,0,1,0,0] : [3,3,3,2,2,2,1,1,1,0,0];
    const places = [];
    slots.forEach((n,layer) => {
      for (let j=0; j<n; j++) {
        const isBox = floor((j+1)*packages[layer]/n)>floor(j*packages[layer]/n);
        if (isBox===boxes) places.push([layer,j*tau/n+layer*2.4+.46]);
      }
    });
    const count = places.length;
    const geo = boxes ? new T.BoxGeometry() : new T.SphereGeometry(1,20,14);
    const mat = new T.ShaderMaterial({uniforms,defines:boxes ? { PACKAGE:1 } : {},
      vertexShader:jewelVertex,fragmentShader:jewelFragment});
    const mesh = new T.InstancedMesh(geo,mat,count);
    const phases = [], dummy = new T.Object3D();
    for (let i=0; i<count; i++) {
      const [layer,a] = places[i];
      const [x,y,z] = plume(layer,a,.74,0);
      dummy.position.set(x*1.02,y+.036,z*1.02);
      dummy.scale.setScalar((boxes ? .211 : .097)*(1.12-.042*layer));
      dummy.rotation.set(.18,.23-a,(rand()-.5)*.93);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      // Invert the ribbon's cubic ease so a jewel opens as its tier is crossed.
      const tier = min(1,max(0,(dummy.position.y+2.49)/(5.28*1.035)));
      const phase = max(0,.5-sin(Math.asin(1-2*tier)/3)-.09+.04*rand());
      phases.push(phase);
      halos.position.push(...dummy.position.toArray());
      halos.seed.push(phase,dummy.scale.x*(boxes ? 3 : 6),rand());
    }
    geo.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array(phases),1));
    mesh.frustumCulled = false;
    tree.add(mesh);
    return mesh;
  }

  function scenery(T, mobile, uniforms) {
    const root = new T.Group(), tree = new T.Group();
    root.add(tree);
    function texture(ctx) {
      const tex = new T.CanvasTexture(ctx.canvas);
      if (mobile) { tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; }
      return tex;
    }
    uniforms.mountains = {value:texture(alps(mobile))};
    const velvet = texture(garden(mobile));
    velvet.wrapS = velvet.wrapT = T.RepeatWrapping;
    uniforms.velvet = {value:velvet};
    const updateGift = present(T,root,texture,uniforms);

    function geometry(data) {
      const geo = new T.BufferGeometry();
      for (const [key,values] of Object.entries(data)) {
        geo.setAttribute(key,new T.Float32BufferAttribute(values,key==='fiber' ? 2 : 3));
      }
      return geo;
    }
    function layer(parent,geo,vertexShader,fragmentShader,order,defines={},points=false) {
      const material = new T.ShaderMaterial({
        uniforms, vertexShader, fragmentShader, defines,
        depthWrite:false, depthTest:order>0 && order<9, transparent:order>0,
        blending: order===10 || order===0 || defines.CORE || defines.BODY
          ? T.NormalBlending : T.AdditiveBlending,
        side:T.DoubleSide, forceSinglePass:true
      });
      const mesh = points ? new T.Points(geo,material) : new T.Mesh(geo,material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      parent.add(mesh);
      return mesh;
    }
    const plane = new T.PlaneGeometry(2,2);
    layer(root,plane,quad,environment,0).renderOrder = -5;
    const bed = new T.PlaneGeometry(2,.16).translate(0,-.92,0);
    layer(root,bed,quad,foreground,10);
    layer(root,geometry(roseBed(mobile)),roses,glow,1,{},true);
    layer(root,geometry(weatherData(mobile,true)),snow,glow,1,{WEATHER:1},true);
    layer(root,geometry(weatherData(mobile,false)),snow,glow,12,{WEATHER:1},true);
    const foliage = ['CORE','BODY','FROST'].map((kind,i) =>
      layer(tree,geometry(particles(mobile,kind)),morph,velvetPoint,2+i,{[kind]:1},true));
    const dust = layer(tree,geometry(sparks(mobile,false)),effects,glow,5,{},true);
    const heart = layer(root,geometry(sparks(mobile,true)),effects,glow,6,{HEART:1},true);

    const strip = new T.PlaneGeometry(1,2,mobile ? 360 : 720,1);
    strip.translate(.5,0,0);
    const guide = layer(root,strip,trail,silk,4);
    const counter = layer(root,strip,trail,silk,4,{SECONDARY:1});
    const ribbon = layer(tree,strip,trail,silk,4,{RIBBON:1});
    const quads = [];
    for (const i of [0,1,2,3,4,5,6]) {
      for (const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) quads.push(x,y,i);
    }
    layer(root,geometry({position:quads}),beacon,radiance,9);
    const halos = {position:[],seed:[]};
    const balls = ornaments(T,tree,uniforms,mobile,false,halos);
    const boxes = ornaments(T,tree,uniforms,mobile,true,halos);
    const gleam = layer(tree,geometry(halos),common + `
      attribute vec3 seed;
      void main() {
        float z = (modelViewMatrix*vec4(position,1.)).z+length(cameraPosition);
        float age = t-16.4-seed.x*3.;
        float f = smoothstep(0.,.57,age)*smoothstep(-.24,.26,z);
        float sparkle = pow(.5+.5*sin(t*3.7+seed.z*86.),4.);
        float shimmer = .47+.31*sparkle+.32*exp(-6.*age*age);
        pointAt(position,seed.y*1.21,.85*f*shimmer,mix(vec3(1.,.07,.16),vec3(1.,.66,.54),sparkle),sparkle);
      }`,glow,5,{},true);

    return {
      root,
      update(t) {
        updateGift(t);
        dust.visible = (t>=1.2 && t<9.86) || t>=16.4;
        guide.visible = counter.visible = t>=3.4 && t<6.86;
        for (const part of foliage) part.visible = t>=3.4;
        ribbon.visible = gleam.visible = balls.visible = boxes.visible = t>=16.4;
        heart.visible = t>=19.4;
        tree.rotation.y = .11*max(0,t-13)*smooth(13,16.4,t);
      },
      dispose() {
        const resources = new Set();
        root.traverse(obj => {
          if (obj.geometry) resources.add(obj.geometry);
          if (obj.material) resources.add(obj.material);
          if (obj.material?.map) resources.add(obj.material.map);
          if (obj.isInstancedMesh) resources.add(obj);
        });
        for (const u of Object.values(uniforms)) if (u.value?.isTexture) resources.add(u.value);
        for (const item of resources) item.dispose();
        root.removeFromParent();
      }
    };
  }

  function build(T, canvas) {
    if (canvas.clientWidth===300 && canvas.clientHeight===150 &&
        !canvas.style.width && !canvas.style.height) {
      canvas.style.width = '100vw';
      canvas.style.height = '100vh';
    }
    const lowPower = (canvas.clientWidth||innerWidth)<=768 || matchMedia('(pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({canvas,antialias:!lowPower,alpha:false,stencil:false,powerPreference:lowPower?'low-power':'high-performance'});
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(44,1,.1,90);
    const focal = .5/Math.tan(22*PI/180);
    const u = {aim:{value:new T.Vector2()}};
    for (const key of ['t','pixels','dpr','boost','aspect','center','distanceToTree',
      'flash','mist','crown','pulse','spread','yaw','lift','breath','maxPoint']) u[key] = {value:0};
    const pointer = matchMedia('(pointer: coarse)');
    u.center.value = .5;
    let set, mobile, wide, distance, width, height, dpr;
    let dprCap = 1.25, slowFrames = 0, lastFrameAt = 0, resizeTimer = 0;
    let start = null, stage = -1, frame, run = 0;
    function resize() {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
      const low = w<=768 || pointer.matches;
      const ratio = min(devicePixelRatio||1,low ? dprCap : 2);
      if (w===width && h===height && dpr===ratio && low===mobile) return;
      // Ignore Safari address-bar height jitter on mobile: reallocating the
      // drawing buffer repeatedly pressures iOS GPU memory.
      if (low && mobile && w===width && dpr===ratio && Math.abs(h-height)<140) return;
      width = w; height = h; dpr = ratio;
      const aspect = w/h;
      wide = !low && aspect>1.05;
      const span = max(wide ? 9.64 : 10.8,6.41/aspect);
      distance = focal*span;
      renderer.setDrawingBufferSize(w,h,ratio);
      camera.aspect = u.aspect.value = aspect;
      u.dpr.value = dpr;
      u.pixels.value = h*dpr*focal;
      u.boost.value = low ? 1.39 : 1;
      u.maxPoint.value = low ? 48 : 64;
      u.spread.value = min(1,span*aspect/13.6);
      if (mobile===low) return;
      mobile = low;
      set?.dispose();
      set = scenery(T,mobile,u);
      scene.add(set.root);
      // Compile every stage before starting the clock, not at its first reveal.
      if (!mobile) renderer.compile(scene,camera);
      // r160 defers link checks and shader deletion until first uniform
      // access. Finish that work even for stages skipped by a resize.
      if (!mobile) for (const program of renderer.info.programs) program.getUniforms();
    }

    // Seconds, distance / D0, pitch, yaw. Each stop has zero end velocity.
    const shots = [
      [0,   .78,.055,-.06], [1.2, .72,.068,-.02], [2,   .70,.068,  0],
      [3.4, .88,.095, .08], [6.4,1.04,.135, .16], [6.8, .99,.135,.16],
      [9.8,1.24,.255, .06], [13, 1.18,.235,-.22], [16.4,.98,.125,  0],
      [19.4,.95,.118,   0]
    ];
    function compose(t) {
      let i = 1;
      while (i<shots.length-1 && t>shots[i][0]) i++;
      const a = shots[i-1], b = shots[i];
      const f = smooth(a[0],b[0],t);
      const k = b[0]===9.8 ? 1-pow(1-f,3) : f;
      const pitch = a[2]+(b[2]-a[2])*k, yaw = a[3]+(b[3]-a[3])*k;
      const age = max(0,t-6.8);
      const recoil = .012*sin(72*age)*(1-smooth(0,.3,age));
      const drift = .004*sin(1.18*t)*smooth(19.4,21,t);
      const d = distance*(a[1]+(b[1]-a[1])*k+recoil+drift);
      const shift = wide ? .06*smooth(19.45,20.95,t) : 0;
      const lift = .18*(1-smooth(2,5.1,t))*min(1,12/distance);
      u.aim.value.set(cos(pitch),sin(pitch));
      u.yaw.value = yaw;
      u.lift.value = lift;
      u.distanceToTree.value = d;
      u.center.value = .5-shift;
      camera.position.set(d*cos(pitch)*sin(yaw),d*sin(pitch),d*cos(pitch)*cos(yaw));
      camera.lookAt(0,0,0);
      camera.setViewOffset(width,height,width*shift,height*lift,width,height);
    }
    let nextRenderAt = 0;
    function animate(now) {
      frame = requestAnimationFrame(animate);
      const t = start===null ? 0 : max(0,(now-start)/1000);
      // Mobile: 45fps during play; after the finale settles (t>=30) drop to
      // ~10fps so sustained GPU/compositor pressure cannot kill the tab.
      // A render schedule (not a plain interval check) averages 45fps on
      // both 60Hz and 120Hz displays. Desktop renders every rAF (60fps+).
      // Particle count and desktop rendering are untouched.
      if (mobile) {
        const interval = t>=30 ? 100 : 1000/45;
        if (now+4<nextRenderAt) return;
        nextRenderAt = nextRenderAt<now-interval ? now+interval
          : nextRenderAt+interval;
      }
      const playback = run;
      while (stage>=0 && stage+1<stages.length && t>=stages[stage+1][1]) {
        notify(stages[++stage][0]);
        if (run!==playback) return;
      }
      u.t.value = t;
      u.breath.value = smooth(6.45,6.8,t)*(1-smooth(6.8,7.04,t));
      u.flash.value = (.025+.013*sin(5*t)+.42*smooth(1.2,2,t))*(1-smooth(2.05,3.4,t));
      u.pulse.value = smooth(6.8,6.9,t)*(1-smooth(6.94,8,t));
      u.mist.value = smooth(7.65,9.8,t)*(.65+.35*smooth(13,16.4,t));
      u.crown.value = smooth(19.4,20.93,t)*(.85+.15*sin(5*t));
      compose(t);
      set.update(t);
      renderer.render(scene,camera);
      // Adaptive resolution (mobile only, during play only -- never during
      // the 10fps finale, where gaps are intentional): sustained slow
      // frames drop DPR 1.25 -> 1.0 once. Particle count is never touched.
      if (mobile && dprCap>1 && t<30) {
        if (lastFrameAt && now-lastFrameAt>40) {
          if (++slowFrames>=90) { dprCap = 1; slowFrames = 0; resize(); }
        } else slowFrames = max(0,slowFrames-2);
      }
      lastFrameAt = now;
    }
    resize();
    function scheduleResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize,180);
    }
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(canvas);
    window.addEventListener('resize',scheduleResize);
    pointer.addEventListener('change',resize);
    frame = requestAnimationFrame(animate);
    return {
      restart() {
        run++;
        stage = 0;
        start = performance.now();
        notify(stages[0][0]);
      },
      dispose() {
        run++;
        cancelAnimationFrame(frame);
        observer.disconnect();
        clearTimeout(resizeTimer);
        window.removeEventListener('resize',scheduleResize);
        pointer.removeEventListener('change',resize);
        set.dispose();
        // A canvas may be initialized again with this same WebGL context.
        // CanvasTexture leaves UNPACK_FLIP_Y enabled, invalid for 3D uploads.
        const gl = renderer.getContext();
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        renderer.dispose();
      }
    };
  }
})();
