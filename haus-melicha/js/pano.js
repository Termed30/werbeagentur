/* Zeichnet den berechneten Blick von Lessach nach Süden, beleuchtet nach echtem Sonnenstand. */
(function () {
  const A0 = 84, A1 = 268, E0 = -6, E1 = 17, RAD = Math.PI / 180;
  const LAT = 46.538, LON = 14.05;

  // Sonnenstand in Lessach. t = Ortszeit in Stunden (Sommer- bzw. Winterzeit)
  function sun(t, summer) {
    const dec = (summer ? 23.44 : -23.44) * RAD, lat = LAT * RAD;
    const utc = t - (summer ? 2 : 1), eot = summer ? -0.03 : 0.03;
    const H = (utc + LON / 15 + eot - 12) * 15 * RAD;
    const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat));
    return { az: az / RAD + 180, alt: alt / RAD };
  }

  const FS = `
precision highp float;
uniform vec2 R; uniform float yaw, ppd, ve, hor, sAz, sAlt, winter, dpr, clock, garten, soAz, soEl, moAz, moEl, dunkel;
uniform sampler2D N, M, GS, GW;
const float D2R = .01745329;
float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
vec3 dirv(float az,float al){ return vec3(sin(az*D2R)*cos(al*D2R),cos(az*D2R)*cos(al*D2R),sin(al*D2R)); }

vec3 skyCol(float az,float el){
  float day=smoothstep(-5.,9.,sAlt), night=1.-smoothstep(-13.,-3.,sAlt), low=smoothstep(-9.,-1.,sAlt)*(1.-smoothstep(4.,17.,sAlt));
  float h=1.-exp(-max(el,0.)/11.);
  vec3 dz=mix(vec3(.05,.30,.62),vec3(.06,.31,.62),winter), dh=mix(vec3(.60,.82,.94),vec3(.70,.86,.95),winter);
  vec3 tz=vec3(.05,.19,.40), th=vec3(.86,.74,.68);
  vec3 nz=vec3(.022,.045,.105), nh=vec3(.10,.165,.27);
  vec3 c=mix(mix(th,tz,h),mix(dh,dz,h),day);
  c=mix(c,mix(nh,nz,h),night);
  float da=az-soAz, de=el-soEl;
  float g=exp(-(da*da*.0011+de*de*.006));
  c+=low*(1.-night)*g*vec3(.62,.27,.05);
  c+=day*(1.-low)*g*vec3(.16,.13,.08);
  return c;
}

float trees(vec2 a,float d){            // Waldstruktur, Korngröße nach Entfernung
  float sz=clamp(6./d/D2R,.045,.42), L=log2(sz), f=fract(L), l=exp2(floor(L));
  vec2 q=vec2(a.x,a.y*.62);
  float n0=vn(q/l)+.5*vn(q/l*2.1), n1=vn(q/l*.5)+.5*vn(q/l*1.05);
  return mix(n0,n1,f)/1.5;
}

void main(){
  vec2 px=gl_FragCoord.xy/dpr, r=R/dpr;
  float az=yaw+(px.x-r.x*.5)/ppd, el=(px.y-r.y*hor)/ppd/ve;
  vec3 sky=skyCol(az,el);
  float night=1.-smoothstep(-13.,-3.,sAlt), day=smoothstep(-5.,9.,sAlt), low=smoothstep(-11.,-1.,sAlt)*(1.-smoothstep(4.,17.,sAlt));

  // Sterne
  vec2 sp=vec2(az,el*ve)*2.6, sc=floor(sp); float sh=hash(sc);
  float st=step(.86,sh)*smoothstep(.10,.0,length(fract(sp)-.5-.35*(vec2(hash(sc+3.),hash(sc+7.))-.5)));
  sky+=night*st*(.35+.65*hash(sc+11.));

  // Wolken: ziehen mit der Uhrzeit
  vec2 cp=vec2((az+clock*3.5)*.075,el*ve*.19);
  float cl=smoothstep(.54,.80,fbm(cp+vec2(0.,4.))+.10*fbm(cp*5.))*smoothstep(2.,16.,el)*(1.-smoothstep(20.,42.,el));
  vec3 cc=mix(vec3(.09,.14,.23),mix(vec3(1.,.80,.68),vec3(.97,.98,1.),day),1.-night);
  sky=mix(sky,cc,cl*mix(.30,.72,1.-night)*mix(1.,.42,low));

  // Sonne
  float sd=length(vec2(az-soAz,(el-soEl)*ve));
  vec3 sc3=mix(vec3(1.,.72,.42),vec3(1.,.97,.90),day);
  float up=smoothstep(-9.,-4.,sAlt);
  sky=mix(sky,sc3,up*smoothstep(1.35,1.15,sd));
  sky+=up*sc3*(.34*exp(-sd*.42)+.10*exp(-sd*.09));

  // Mond: zunehmend, mit dunklen Flecken
  vec2 mv=vec2(az-moAz,(el-moEl)*ve)/1.25; float mr=length(mv);
  float mo=1.-smoothstep(-6.,2.,sAlt);
  if(mr<9.&&mo>0.){
    float kante=smoothstep(1.,.93,mr), mz=sqrt(max(0.,1.-mr*mr));
    float licht=smoothstep(-.05,.30,dot(vec3(mv,mz),normalize(vec3(.72,.10,.52))));
    float fleck=smoothstep(.42,.66,fbm(mv*1.7+vec2(3.,8.)));
    vec3 mc=mix(vec3(.95,.93,.86),vec3(.70,.71,.70),fleck*.75)*(.80+.20*mz);
    sky=mix(sky,mix(sky*.85+.02,mc,licht),kante*mo);
    sky+=mo*(1.-kante)*vec3(.52,.60,.74)*(.20*exp(-(mr-1.)*1.1)+.07*exp(-(mr-1.)*.35))*smoothstep(9.,6.,mr);
  }

  vec2 uv=vec2((az-${A0}.)/${A1 - A0}.,(${E1}.-el)/${E1 - E0}.);
  vec3 col=sky;
  if(el<${E1}.){
    vec2 u=vec2(uv.x,min(uv.y,.997));
    vec4 m=texture2D(M,u); vec3 n=normalize(texture2D(N,u).xyz*2.-1.);
    float land=1.-smoothstep(.966,.985,m.r);
    float d=40.*exp(min(m.r,.96)/.96*6.6528);
    float fo=smoothstep(.15,.6,m.g), ro=m.b;
    float below=max(0.,-6.-el);
    float t=trees(vec2(az,el),d), gr=fbm(vec2(az*3.,el*14.)*clamp(900./d,.6,5.));
    float near=1.-smoothstep(400.,2600.,d);
    n=normalize(n+vec3((t-.5)*fo*.9,0.,(t-.5)*fo*.3)+vec3((gr-.5)*ro*1.1,(gr-.5)*ro*.8,0.));

    vec3 meadow=mix(vec3(.20,.30,.14),vec3(.32,.40,.20),gr);
    vec3 wood=mix(vec3(.045,.105,.065),vec3(.13,.215,.095),t);
    vec3 stone=mix(vec3(.46,.45,.42),vec3(.70,.69,.65),gr);
    float gz=fbm(vec2(az*1.6,60./max(1.,2.5-el)));meadow*=mix(1.,.80+.40*gz,1.-smoothstep(150.,1500.,d));
    float flat_=smoothstep(.45,.8,n.z);
    vec3 snow=vec3(.80,.83,.87);
    meadow=mix(meadow,snow*(.95+.07*gr),winter);
    stone=mix(stone,snow,winter*mix(.35,.95,flat_));
    wood=mix(wood,mix(vec3(.09,.13,.14),snow*.85,smoothstep(.42,.80,t)*.75),winter);
    vec3 al=mix(mix(meadow,wood,fo),stone,ro);

    vec3 L=dirv(sAz,max(sAlt,3.)*.8+9.);
    float nl=clamp(dot(n,L),-.2,1.); nl=max(0.,(nl+.2)/1.2);
    float sunI=smoothstep(-3.,5.,sAlt);
    vec3 sunC=mix(vec3(1.,.66,.40),vec3(1.,.95,.86),smoothstep(0.,20.,sAlt));
    vec3 amb=mix(vec3(.105,.15,.25),mix(vec3(.33,.45,.60),vec3(.44,.52,.61),day),1.-night);
    col=al*(amb*(.72+.28*n.z)+sunC*sunI*nl*1.15);
    col*=1.-.20*smoothstep(.62,1.05,dot(col,vec3(.3,.6,.1)));
    // Alpenglühen auf den Gipfeln
    col+=low*(1.-night)*ro*max(0.,dot(n,dirv(sAz,14.)))*vec3(.34,.12,.05);

    vec3 hz=skyCol(az,1.5)*mix(.92,.80,day);
    hz=mix(hz,vec3(dot(hz,vec3(.3,.6,.1)))*vec3(.90,1.,1.14),.45*smoothstep(3000.,300.,d));
    float fog=1.-exp(-d/mix(15000.,19000.,winter));
    col=mix(col,hz,fog*.86);
    // Talnebel am Morgen
    float mist=exp(-pow((el-.9)*1.1,2.))*smoothstep(1200.,4200.,d)*low;
    col=mix(col,hz*1.05,mist*.55*fbm(vec2(az*.35+clock,el*1.4))*1.5);

    // Lichter im Tal
    vec2 lp=vec2(az,el*ve)*1.5, lc=floor(lp);
    float li=step(.62,hash(lc+31.))*(1.-fo)*(1.-ro)*smoothstep(500.,900.,d)*(1.-smoothstep(5200.,8000.,d))*step(el,2.6);
    float ld=length(fract(lp)-.5-.5*(vec2(hash(lc+5.),hash(lc+9.))-.5));
    col+=(1.-smoothstep(-7.,-1.,sAlt))*li*(smoothstep(.12,.05,ld)+.20*smoothstep(.27,.0,ld))*vec3(1.,.74,.36);

    col*=1.-.55*smoothstep(0.,7.,below);
    col=mix(sky,col,land);
  }
  // Vordergrund: Balkonblumen und Garten, beleuchtet wie der Rest
  if(garten>0.&&el<15.){
    vec2 g=vec2(uv.x,clamp((15.-el)/32.,0.,.997));
    vec4 f=mix(texture2D(GS,g),texture2D(GW,g),winter);
    vec3 la=mix(vec3(.13,.18,.30),mix(vec3(.55,.65,.86),vec3(.95,.97,.98),day),1.-night)+low*(1.-night)*vec3(.12,.03,-.02);
    f.rgb*=la; f.rgb*=1.-.16*smoothstep(.70,1.,max(f.r,max(f.g,f.b)));
    col=col*(1.-f.a*garten)+f.rgb*garten;
  }
  // Abdunklung hinter der Schrift, Sonne und Mond bleiben hell
  float fy=1.-px.y/r.y, ab=fy<.42?mix(.42,.12,fy/.42):.12*(1.-smoothstep(.42,.58,fy));
  ab*=mix(1.,smoothstep(1.1,6.,sd),up)*mix(1.,smoothstep(.9,2.6,mr),mo);
  col=mix(col,vec3(.016,.078,.17),min(.9,ab*dunkel+max(0.,dunkel-1.)*.42*(1.-smoothstep(.5,.85,fy))*(dunkel>1.?1.:0.))); col=mix(col,vec3(.016,.047,.10),.28*smoothstep(.8,1.,fy)*dunkel);
  col+=(hash(gl_FragCoord.xy)-.5)/255.;
  gl_FragColor=vec4(col,1.);
}`;

  function img(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }

  async function create(canvas, gartenBilder, neu) {
    const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl || !window.PANO || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return null;
    const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const P = gl.createProgram();
    gl.attachShader(P, mk(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(P, mk(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
    const pics = await Promise.all([img(PANO.n), img(PANO.m)]);
    const lade = (im, i, form) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, form === gl.RGBA);
      gl.texImage2D(gl.TEXTURE_2D, 0, form, form, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    };
    pics.forEach((im, i) => lade(im, i, gl.RGB));
    let garten = 0;
    // Berge sofort zeigen, Garten nachladen und einblenden
    const laden = gartenBilder ? Promise.all(gartenBilder.map(img)).then(g => {
      g.forEach((im, i) => lade(im, i + 2, gl.RGBA)); if (!neu) { garten = 1; return; }
      const t0 = performance.now(), ein = () => { garten = Math.min(1, (performance.now() - t0) / 400); neu(); if (garten < 1) requestAnimationFrame(ein); }; ein();
    }).catch(() => {}) : null;
    if (!neu) await laden;
    const U = {}; ['R', 'yaw', 'ppd', 've', 'hor', 'sAz', 'sAlt', 'winter', 'dpr', 'clock', 'N', 'M', 'GS', 'GW', 'garten', 'soAz', 'soEl', 'moAz', 'moEl', 'dunkel'].forEach(k => U[k] = gl.getUniformLocation(P, k));
    gl.uniform1i(U.N, 0); gl.uniform1i(U.M, 1); gl.uniform1i(U.GS, 2); gl.uniform1i(U.GW, 3);
    return {
      draw(o) {
        const w = canvas.clientWidth, h = canvas.clientHeight, dpr = o.dpr || Math.min(devicePixelRatio || 1, w > 900 ? 1.5 : 2);
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        gl.viewport(0, 0, W, H);
        gl.uniform2f(U.R, W, H); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.soAz, o.soAz ?? o.sAz); gl.uniform1f(U.soEl, o.soEl ?? o.sAlt * .55); gl.uniform1f(U.moAz, o.moAz ?? -999); gl.uniform1f(U.moEl, o.moEl ?? 0); gl.uniform1f(U.dunkel, o.dunkel || 0); gl.uniform1f(U.garten, o.garten === 0 ? 0 : garten);
        for (const k of ['yaw', 'ppd', 've', 'hor', 'sAz', 'sAlt', 'winter', 'clock']) gl.uniform1f(U[k], o[k]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }
  window.Pano = { create, sun, A0, A1 };
})();
