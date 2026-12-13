'use strict';

// The coordinates below are measured in each image’s native pixels.
// Each opening follows the architecture in that exposure. The next view
// becomes visible through the opening before the near plane passes the lens.
window.createPassage = function (canvas, scenes) {
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx || !window.Path2D) return;
  const stage = canvas.parentElement;
  const W = 1672, H = 941;
  const stops = scenes.map(scene => scene.querySelector('.landscape'));
  const runs = [
    {
      asset:'threshold', aim:[1154,358], entryScale:4.3,
      entry:'M1017 107 L1281 57 L1361 698 L1201 700 Q1204 553 1169 554 Q1124 558 1136 701 L990 697 Z',
      opening:'M837 -60 Q567 459 519 727 L409 892 L683 800 L1054 840 L1250 885 Q1390 442 1118 -60 Z',
      middle:[974,645], landing:[1132,665], ratio:2.03, focus:.585,
      tint:'255,195,112'
    },
    {
      asset:'arch', aim:[1142,672], entryScale:12.5,
      entry:'M1095 715 L1095 661 C1096 601 1186 590 1188 657 L1188 709 Z',
      opening:'M394 769 L394 446 C407 -60 1265 -90 1303 454 L1306 787 Q859 705 394 769Z',
      middle:[1117,305], landing:[1183,267], ratio:1.19, focus:.53,
      tint:'255,205,138'
    },
    {
      asset:'bay', aim:[1340,408], entryScale:5.8,
      entry:[
        'M1161 225 L1448 115 Q1540 406 1560 716 L1244 658 Q1224 440 1161 225Z',
        'M992 267 L1124 231 Q1183 464 1194 648 L1034 626 Q1027 431 992 267Z',
        'M1086 -5 L1410 -5 L1442 101 L1157 199Z',
        'M935 0 L1048 0 L1117 215 L985 244Z',
        'M826 291 L960 270 Q996 462 996 553 L848 525Z'
      ].join(' '),
      opening:'M227 400 Q223 37 1017 -45 L1395 -45 Q1599 105 1601 485 Q1607 649 1450 798 L840 727 L390 659 Z',
      middle:[1119,311], landing:[1228,321], ratio:1.088, focus:.60,
      tint:'188,235,255'
    }
  ];
  const handheld = [
    {
      opening:'M533 -10 C298 103 194 725 212 1201 L410 1211 L540 1260 L806 1212 Q925 284 533 -10 Z',
      middle:[524,930], ratio:2.07
    },
    {
      opening:'M94 1071 L94 729 C98 164 917 144 966 712 L966 1104 Q586 1029 94 1071 Z',
      middle:[810,569], ratio:1.18
    },
    {
      opening:'M104 939 C-25 364 350 185 719 170 Q1026 123 1016 738 Q1022 1060 826 1188 L269 1110 Z',
      middle:[660,659], ratio:1.165
    }
  ];
  const clamp = t => Math.min(1,Math.max(0,t));
  const ease = (t,a,b) => {const x=clamp((t-a)/(b-a));return x*x*(3-2*x)};
  const lerp = (a,b,t) => a+(b-a)*t;
  let width, height, portrait;
  let current=0, reduced=false;
  let crossings=[], layers, activeRun=-1;

  // Reuse the masks until the camera moves to a different crossing.
  function nearPlane(photo, outline, softness) {
    const plane = document.createElement('canvas');
    plane.width=photo.naturalWidth;
    plane.height=photo.naturalHeight;
    const c=plane.getContext('2d');
    c.drawImage(photo,0,0);
    c.globalCompositeOperation='destination-out';
    c.filter='blur('+softness+'px)';
    c.fill(new Path2D(outline));
    return plane;
  }
  function prepare(i) {
    if (i===activeRun) return;
    const run=crossings[i];
    layers={
      outer:nearPlane(stops[i],run.entry,[12,4,3][i]),
      inner:nearPlane(run.photo,run.opening,i===1?3:10)
    };
    activeRun=i;
  }
  function frame(focus, h=height, w=W, sourceH=H) {
    const k=Math.max(width/w,h/sourceH);
    return { x:(width-w*k)*focus, y:(h-sourceH*k)*.5, k };
  }
  function resting(i) {
    const h=portrait ? height*(i ? .69 : height<=670 || width<=374 ? .65 : .71) : height;
    return frame(portrait ? (i ? .72 : .79) : .70,h);
  }
  function place(img,view,alpha=1) {
    if(alpha<=0) return;
    ctx.globalAlpha=alpha;
    ctx.drawImage(img,view.x,view.y,(img.naturalWidth||img.width)*view.k,(img.naturalHeight||img.height)*view.k);
  }
  // The focal point travels with the aperture, rather than with the viewport.
  function approach(view,point,scale,pan) {
    const x=view.x+point[0]*view.k, y=view.y+point[1]*view.k;
    const k=view.k*scale;
    return {
      x:Math.min(0, Math.max(width-W*k,lerp(x,width*.5,pan)-point[0]*k)),
      y:Math.min(0, Math.max(height-H*k,lerp(y,height*.5,pan)-point[1]*k)),
      k
    };
  }
  function light(x,y,r,tint,amount) {
    if(amount<=0) return;
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,'rgba('+tint+',1)');
    gradient.addColorStop(.4,'rgba('+tint+',.43)');
    gradient.addColorStop(1,'rgba('+tint+',0)');
    ctx.globalAlpha=amount;
    ctx.globalCompositeOperation='screen';
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,height);
    ctx.globalCompositeOperation='source-over';
  }
  function advance(view,point,scale) {
    const k=view.k*scale;
    return {x:view.x+point[0]*(view.k-k),y:view.y+point[1]*(view.k-k),k};
  }
  function enter(i,u,run,center) {
    const start=resting(i);
    const pan=ease(u,.04,.91);
    const scale=run.entryScale ** ease(u,i===0 ? .04 : 0,1);
    const view=approach(start,run.aim,scale,pan);
    const [fx,fy]=run.aim;
    const x=view.x+fx*view.k,y=view.y+fy*view.k;
    place(run.photo,advance(center,run.middle,1+.08*u*u));
    const open=ease(u,.32,.55);
    const release=ease(u,i===2 ? .66 : .54,.94);
    place(stops[i],view,1-open);
    if(open>0) place(layers.outer,view,1-release);
    light(x,y,Math.max(width,height)*.68,run.tint,Math.sin(Math.PI*ease(u,.21,.93))*.47);
  }
  function emerge(i,u,run,center) {
    const end=resting(i+1);
    const [sx,sy]=run.middle, [dx,dy]=run.landing;
    const f=1-(1-clamp(u/.66))**1.7;
    const x=lerp(center.x+sx*center.k,end.x+dx*end.k,f);
    const y=lerp(center.y+sy*center.k,end.y+dy*end.k,f);
    // The lintel and rail are closer to the camera than the landmark. A single
    // camera advance projects their edges outward at a faster rate.
    const k=lerp(center.k*1.08,end.k*run.ratio,f);
    const far={x:x-k*sx,y:y-k*sy,k};
    const nearK=k/(1-(portrait ? .32 : .78)*ease(u,.49,.98));
    const near={x:x-nearK*sx,y:y-nearK*sy,k:nearK};
    const settle=ease(u,.52,.72);
    place(stops[i+1],end);
    if (portrait && end.y+H*end.k<height) {
      // Feather the edge of the landing image into the mobile reading area.
      const bottom=end.y+H*end.k;
      const shadow=ctx.createLinearGradient(0,bottom-height*.19,0,bottom);
      shadow.addColorStop(0,'rgba(9,14,17,0)');
      shadow.addColorStop(1,'#090e11');
      ctx.fillStyle=shadow;
      ctx.fillRect(0,0,width,height);
    }
    place(run.photo,far,1-settle);
    if (settle>0) place(layers.inner,near,1-ease(u,.54,portrait ? .78 : .96));
    light(x,y,Math.max(width,height)*.46,run.tint,.16*Math.sin(Math.PI*settle));
  }

  // Project a sparse field of dust along the same reversible camera path.
  function dust(t,tint) {
    const strength=4*t*(1-t);
    const span=Math.min(width,height);
    ctx.fillStyle='rgb('+tint+')';
    for(let i=0;i<100;i++) {
      const z=(i*.75487766+1.34*t)%1;
      const depth=1/(1.23-z);
      const angle=i*2.39996;
      const radius=depth*(.04+.47*(i*.4142%1));
      const x=width*(.5+Math.cos(angle)*radius);
      const y=height*(.5+Math.sin(angle)*radius);
      if(x<0 || x>width || y<0 || y>height) continue;
      const size=Math.max(.45,span*.0008*depth);
      ctx.globalAlpha=strength*Math.sin(Math.PI*z)*.72;
      ctx.beginPath();
      ctx.arc(x,y,size,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha*=.14;
      ctx.beginPath();
      ctx.arc(x,y,size*2.8,0,Math.PI*2);
      ctx.fill();
    }
  }
  function resize(still) {
    reduced=still;
    if (still) return;
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if(!width || !height)return;
    const vertical=matchMedia('(max-aspect-ratio: 1/1)').matches;
    if (portrait!==vertical) {
      portrait=vertical;
      activeRun=-1;
      layers=null;
      crossings=runs.map((run,i)=>{
        const photo=new Image();
        photo.decoding='async';
        photo.fetchPriority=i===0?'auto':'low';
        photo.onload=draw;
        photo.src='assets/'+run.asset+(portrait?'-portrait':'')+'.webp';
        return {...run,...(portrait?handheld[i]:{}),photo};
      });
    }
    const ratio=Math.min(devicePixelRatio,1.8,Math.sqrt(2048000/(width*height)));
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h) {
      canvas.width=w;
      canvas.height=h;
      ctx.setTransform(w/width,0,0,h/height,0,0);
    }
  }
  function draw() {
    const i=Math.floor(current);
    const run=crossings[i];
    const t=clamp((current-i-.055)/.89);
    const ready=run && [stops[i],run.photo,stops[i+1]].every(img=>img.complete && img.naturalWidth);
    const flying=!!(ready && !reduced && width && height && t>0 && t<1);
    stage.classList.toggle('flying',flying);
    if(!flying) return;
    stage.style.setProperty('--shade',1-ease(Math.min(t,1-t),.07,.31));
    prepare(i);
    ctx.globalAlpha=1;
    ctx.fillStyle='#090e11';
    ctx.fillRect(0,0,width,height);
    const center=frame(portrait ? .5 : run.focus,height,run.photo.naturalWidth,run.photo.naturalHeight);
    if(t<.5) enter(i,t*2,run,center);
    else emerge(i,t*2-1,run,center);
    dust(t,run.tint);
  }
  for(const img of stops) img.addEventListener('load',draw);
  return {resize, seek(position,still){current=position;reduced=still;draw()}};
};
