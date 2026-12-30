// The same façade is used by survey meshes and the fragments left after impact.
// All distances are in map units, with 3.8 meters per unit.
export const cameraCutaway=`
  uniform vec3 pilot;
  float tileHash(vec2 uv){
    vec3 p=fract(vec3(uv.xyx)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  void keepCameraClear(vec3 p){
    vec3 axis=cameraPosition-pilot;
    vec3 eye=cameraPosition-p;
    float t=dot(eye,axis)/max(.001,dot(axis,axis));
    if(t>0.&&t<1.07&&length(eye-axis*t)<.17+.34*t)discard;
  }
`
export const facade=`
  ${cameraCutaway}
  uniform sampler2D skyline,weatherField;
  uniform vec2 origin;
  float shadowAt(vec3 p){
    vec2 uv=(p.xz-origin+vec2(.50,-.375)*p.y)/448.+.5;
    float mask=1.-smoothstep(.425,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
    if(mask==0.)return 0.;
    vec4 heights=vec4(texture2D(skyline,uv+vec2(-.00034,-.00034)).r,
      texture2D(skyline,uv+vec2(.00034,-.00034)).r,
      texture2D(skyline,uv+vec2(-.00034,.00034)).r,
      texture2D(skyline,uv+vec2(.00034,.00034)).r);
    return mask*dot(smoothstep(.94,1.55,heights*170.-p.y),vec4(.25));
  }
  vec3 surfaceLight(vec3 n,float occlusion){
    float direct=max(0.,dot(n,baySun));
    vec3 bounce=mix(vec3(.222,.196,.188),vec3(.495,.574,.767),n.y*.5+.5);
    return bounce*(1.-.24*occlusion)+vec3(1.37,1.018,.742)*direct*(1.-.94*occlusion);
  }
  float insideFrame(vec2 st,vec2 lo,vec2 hi,vec2 aa){
    vec2 w=smoothstep(-aa,aa,min(st-lo,hi-st));
    return w.x*w.y;
  }
  vec3 exterior(vec3 p,vec3 n,float groundY,float h,float floors,float type,float id,vec3 paint){
    vec3 eye=cameraPosition-p;
    float d=max(.001,length(eye));
    float sunblock=shadowAt(p);
    vec3 illum=surfaceLight(n,sunblock);
    float u=dot(p.xz,vec2(n.z,-n.x));
    float y=p.y-groundY;
    float story=max(.53,h/max(1.,floors));
    float t=y/story;
    bool curtain=type<1.5||type>6.5;
    bool home=type>2.5&&type<3.5;
    bool masonry=type>3.5&&type<4.5;
    bool bronze=type>5.5&&type<6.5;
    bool truss=type>6.5&&type<7.5;
    bool banded=type>7.5;
    float bay=curtain?.46:home?.74:bronze?.712:.648;
    float seed=fract(id*.17331);
    vec2 grid=vec2(u/bay+seed,t);
    vec2 st=fract(grid),cell=floor(grid);
    vec2 aa=clamp(fwidth(grid)*.58,vec2(.001),vec2(.54));
    float blur=smoothstep(.235,.54,max(aa.x,aa.y));
    float panel=tileHash(vec2(cell.x+id,cell.y));
    float room=tileHash(floor(cell*vec2(.5,1.))+id);
    float ao=.7+.30*smoothstep(.03,1.96,y);
    vec3 wall=paint*illum;
    float fleck=texture2D(weatherField,vec2(u,y)*.065).a;
    wall*=.93+.14*fleck;
    if(masonry&&d<105.){
      vec2 brick=vec2(u*15.7,y*46.);
      brick.x+=.5*mod(floor(brick.y),2.);
      vec2 joint=abs(fract(brick)-.5);
      wall*=.86+.24*tileHash(floor(brick));
      wall=mix(wall,vec3(.30,.263,.216)*illum,.4*smoothstep(.392,.49,max(joint.x,joint.y)));
    }
    vec2 lo=curtain?vec2(.024,.131):home?vec2(.21,.282):vec2(.126,.201);
    vec2 hi=curtain?vec2(.976,.94):home?vec2(.79,.856):vec2(.874,.866);
    if(type>4.5&&type<5.5){lo=vec2(.061,.125);hi=vec2(.939,.98);}
    if(bronze){lo=vec2(.166,.086);hi=vec2(.84,.981);}
    if(!home&&!curtain&&!bronze&&!masonry&&seed<.38){lo=vec2(.024,.32);hi=vec2(.976,.89);}
    if(home&&t<1.&&mod(cell.x,4.)<1.){
      lo=vec2(.211,.028);hi=vec2(.807,.798);
      wall*=.82;
    }
    float edge=insideFrame(st,lo-.034,hi+.034,aa);
    float frame=insideFrame(st,lo,hi,aa);
    float glass=insideFrame(st,lo+.023,hi-.022,aa);
    float mullion=1.-smoothstep(.007,.011+aa.x,abs(st.x-.5));
    if(!curtain&&!bronze)glass*=1.-mullion*.8;
    vec3 trim=curtain?vec3(.177,.201,.21):paint*1.34;
    wall=mix(wall,trim*illum,edge);
    wall=mix(wall,vec3(.026,.029,.033)*illum,frame);
    if(!curtain)wall*=1.-.27*insideFrame(st,vec2(.01,.93),vec2(.99,.98),aa);
    vec3 e=eye/d;
    vec3 refl=reflect(-e,n);
    refl.y+=(panel-.5)*.019;
    float fresnel=pow(1.-abs(dot(n,e)),4.);
    vec3 reflected=skyRadiance(normalize(refl));
    // Perspective-dependent reflection of the opposite street wall and sky.
    float theta=atan(refl.x,refl.z);
    vec2 polar=vec2(theta*4.13+seed,refl.y*8.+y*.022);
    float skylineEdge=.39*tileHash(vec2(floor(polar.x),seed))-.105-y*.007;
    float across=1.-smoothstep(skylineEdge-.025,skylineEdge+.019,refl.y);
    vec3 opposite=mix(vec3(.032,.051,.073),vec3(.111,.158,.19),step(.42,fract(polar.y*5.)));
    vec3 tint=curtain?mix(vec3(.34,.728,.986),vec3(.869,.778,.578),step(.823,seed)):vec3(.77,.868,.913);
    float grit=texture2D(weatherField,refl.xz*.232+refl.y*.133).r;
    reflected=mix(reflected*(.79+.38*grit),opposite,across)*tint;
    float blind=1.-smoothstep(.045+room*.85,.055+room*.85,1.-st.y);
    vec3 interior=mix(vec3(.011,.017,.024),vec3(.142,.137,.115),blind*step(.47,room));
    interior+=vec3(.63,.392,.16)*step(.97,panel)*step(.68,room);
    vec3 pane=mix(interior,reflected,(curtain?.513:.208)+.47*fresnel);
    if(bronze)pane*=vec3(1.27,.742,.449);
    pane*=.74+.23*room+.16*panel;
    vec3 result=mix(wall,pane,glass);
    // Spandrel bands, column bays and stone cornices stay legible when
    // individual window mullions drop below a pixel.
    float deck=1.-smoothstep(.06,.094+aa.y,min(st.y,1.-st.y));
    float pier=1.-smoothstep(.048,.083+aa.x,min(st.x,1.-st.x));
    if(home){
      float board=1.-smoothstep(.01,.055+aa.y,abs(fract(t*13.)-.5));
      result*=1.-.181*board*(1.-smoothstep(.005,.07,aa.y));
      float eave=smoothstep(h-.267,h-.146,y);
      result=mix(result,illum*paint*1.32,eave*.87);
      result*=1.-.373*insideFrame(st,vec2(.02,.790),vec2(.98,.846),aa);
    }else if(bronze){
      result=mix(result,paint*illum,pier);
    }else if(curtain){
      result=mix(result,illum*mix(paint,vec3(.58,.62,.65),banded?.62:.22),deck*(banded?.98:.587));
      result=mix(result,paint*illum,pier*(banded?.25:.39));
      if(truss){
        float diag=abs(abs(fract((u+.09)*.098)-.5)-abs(fract(y*.06666)-.5));
        result=mix(result,vec3(.804,.857,.912)*illum,1.-smoothstep(.015,.026+.026*aa.x,diag));
      }
    }else if(seed<.38){
      result=mix(result,illum*paint*1.113,deck*.85);
    }else{
      float bayColumn=1.-smoothstep(.118,.231+aa.x,abs(mod(grid.x+1.5,3.)-1.5));
      result=mix(result,illum*paint*1.24,bayColumn*.86);
      result*=1.-.21*deck;
    }
    float distantRatio=curtain?.72:home?.28:.43;
    vec3 distant=mix(paint*illum,vec3(.058,.098,.146)*(1.01+max(0.,dot(n,baySun))),distantRatio);
    if(curtain){
      distant=mix(distant,mix(opposite,reflected,.464),.68);
      distant*=.69+.58*smoothstep(.08,.91,t/max(1.,floors));
      distant=mix(distant,paint*illum,deck*.235);
    }else if(!home)distant=mix(distant,paint*illum,pier*.397);
    return mix(result,distant,blur)*ao;
  }
`
