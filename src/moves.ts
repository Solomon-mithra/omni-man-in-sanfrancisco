import type {Pose} from './poses'

export type Shot=[x:number,y:number,height:number,angle?:number,elevation?:number]
export type Key={
  t:number,x:number,y:number,pose:Pose,yaw:number,tx:number,ty:number,spin:number,bend:number,
  shot?:Shot
}
export type EventKind='fist'|'floor'|'wave'|'burst'|'launch'|'flash'|'smash'|'charge'|'rush'|'crush'
export type Impact=[t:number,kind:EventKind,x:number,y:number,power?:number,direction?:number]
export type Action={name:string,keys:Key[],events:Impact[],boost?:boolean,ultimate?:boolean}
const front=1.144
export const restShot:Shot=[0,1.17,3.07,0,.06]
function frame(t:number,pose:Pose,x:number,y:number,tx:number,ty=1.15,spin=0,bend=0,yaw=front,shot?:Shot):Key{
  return {t,pose,x,y,tx,ty,spin,bend,yaw,shot}
}
export const home=(t=0)=>frame(t,'idle',-1.03,1.24,1.03)
const start=(t:number)=>frame(t,'guard',-.83,1.17,.8)
function action(name:string,keys:Key[],events:Impact[],boost=false,ultimate=false):Action{
  return {name,keys:[home(),...keys],events,boost,ultimate}
}
function pound(boost:boolean){
  const keys=[
    start(.19),frame(.39,'arc',-.78,1.52,.67),frame(.56,'arc',-.43,1.78,.67,1.16,0,0,1.51),
    frame(.65,'fall',-.29,1.47,.67,1.14,-.08,.21,1.43),
    frame(.71,'impact',-.224,1.105,.652,.958,.184,.169,1.288),
    frame(.79,'slam',-.255,.658,.72,.285,1.39,.18,.94),
    frame(.895,'slam',-.255,.658,.72,.265,1.49,.18,.94)
  ]
  const events:Impact[]=[[.39,'burst',-.95,1,.87],[.71,'fist',.45,1.31],[.79,'floor',.54,.052,1.25]]
  if(boost){
    keys.push(frame(1.04,'arc',-.225,1.29,.72,.52,1.63,.25),frame(1.19,'slam',-.196,.638,.74,.275,1.57,.13,.93),
      frame(1.33,'arc',-.21,1.23,.72,.56,1.26,.62),frame(1.56,'slam',-.17,.655,.77,.273,1.46,.23,.97),
      frame(1.74,'arc',-.28,1.56,.78,.57,1.75,.31,1.64),frame(1.95,'slam',-.126,.609,.85,.274,1.55,.29,1.19),
      frame(2.15,'kneel',-.115,.68,.93,.37,1.65,.42))
    events.push([1.19,'floor',.52,.05,.91],[1.56,'floor',.58,.05,.96],[1.95,'floor',.61,.05,1.63])
  }
  const t=boost?2.24:1
  keys.push(frame(t,'kneel',-.187,.71,.92,.35,1.53,.21),frame(t+.24,'guard',-.33,1.058,1.12,.269,1.51,.032),
    frame(t+.56,'idle',-.64,1.19,1.1,.738,.33,.64),home(t+.88))
  return action('Ground Pound',keys,events,boost)
}
function thoom(boost:boolean){
  const x=boost?-1.36:-1.25
  const keys=[frame(.21,'guard',x,1.06,1.34),frame(.42,'spread',x,.974,1.34,1.15,0,0,1.43),
    frame(.535,'spread',x,.957,1.34,1.15,0,0,1.43),frame(.66,'clap',x+.134,.933,1.34,1.15,0,0,1.54),
    frame(.835,'clap',x+.134,.933,1.34,1.15,0,0,1.54),frame(.959,'clap',x+.16,.946,1.36,1.14,-.12,-.21,1.54),
    frame(1.1,'release',x+.23,.973,1.74,1.31,-.48,-.79)]
  if(boost)keys.push(frame(1.24,'release',-1.15,1,1.48,1.46,.45,.7),frame(1.4,'guard',-1,1.109,1.54,1.03,-.2,-.22),
    frame(1.7,'idle',-1,1.18,1.42,.27,1.56,.25),frame(2.12,'idle',-1,1.19,1.36,.292,1.55,.088),home(2.64))
  else keys.push(frame(1.44,'idle',-1.1,1.15,1.45,1.08,.27,.57),home(1.86))
  const events:Impact[]=[[.66,'wave',x+.904,1.384,boost?1.39:1],[.66,'floor',x,.016,.48],[.951,'fist',1.24,1.431,1]]
  if(boost)events.push([1.19,'wave',1.98,1.44,.78,-1],[1.26,'fist',1.7,1.4,.96,-1],[1.7,'floor',1.15,.05,.91])
  return action('Thoom',keys,events,boost)
}
function rise(boost:boolean){
  const keys=[start(.16),frame(.34,'curl',-.47,.678,.54,1.15,0,0,1.31),
    frame(.456,'rise',-.299,1.05,.43,1.114,-.127,-.33,1.56),frame(.55,'rise',-.29,1.08,.43,1.177,-.199,-.41,1.57)]
  const events:Impact[]=[[.413,'floor',-.32,.07,.83],[.456,'launch',.283,1.59,1.14]]
  if(boost){
    keys.push(frame(.686,'high',-.245,1.771,.54,1.956,-.282,-.46,1.7),
      frame(.771,'rise',-.243,1.756,.52,1.921,-.28,-.64,1.6),frame(.935,'high',-.219,2.201,.51,2.36,-.45,-.38,1.74),
      frame(1.053,'rise',-.21,2.18,.52,2.38,-.47,-.69,1.58))
    events.push([.755,'launch',.421,2.27,.96],[1.053,'launch',.418,2.69,.97])
  }
  const t=boost?1.053:.55,h=boost?.77:0
  keys.push(frame(t+.195,'high',-.141,1.974+h,.659,2.25+h,-.72,-.53,1.58),
    frame(t+.375,'apex',-.143,2.14+h,.88,2.87+h,-1.69,.49,1.43),
    frame(t+.57,'apex',-.139,1.864+h,.94,2.965+h,-2.54,.53),
    frame(t+.89,'curl',-.21,.763,1,2.09,-3.484,.54),
    frame(t+1.12,'idle',-.45,1.15,1.19,boost?.272:1.16,boost?-4.67:-5.6,.275),
    frame(t+1.37,'idle',-.68,1.19,1.138,boost?.32:1.277,boost?-4.69:-6.32,.12),
    frame(t+1.76,'idle',-1.03,1.24,1.03,1.15,-Math.PI*2))
  events.push([t+.89,'floor',-.188,.038,.57])
  if(boost)events.push([t+1.12,'floor',1.1,.06,1])
  return action('Rising Uppercut',keys,events,boost)
}
const pinball=action('Pinball',[
  frame(.27,'guard',-1,1.21,1.03,1.15,0,0,1.04,[-.91,1.617,1.36,.57,.015]),
  frame(.61,'cock',-.89,1.04,.89,1.15,0,0,1.12,[-.78,1.55,1.09,.78,-.11]),
  frame(.86,'curl',-.436,.711,.51),frame(.982,'rise',-.24,1.101,.471,1.146,-.19,-.42,1.58),
  frame(1.269,'high',-.115,1.99,.74,2.925,-.88,.37,1.66),
  frame(1.492,'rush',1.56,3.62,.78,3.29,-1.51,.45,1.47),
  frame(1.636,'cock',2.06,3.59,.77,3.13,-1.68,.23,-1.64),
  frame(1.776,'dash',1.874,3.07,.719,3.038,-1.59,-.753,-1.48),
  frame(1.892,'dash',1.79,2.998,.611,3,-1.644,-.67,-1.48),
  frame(2.197,'rush',-2.76,2.46,-1.472,2.961,-3.1,.56,-1.48),
  frame(2.374,'arc',-2.55,2.744,-1.39,2.627,-4.3,.47,1.13),
  frame(2.551,'dash',-2.2,2.61,-1.01,2.57,-4.96,-.53,1.42),
  frame(2.88,'rush',.89,3.442,.64,2.47,-6.187,.29,1.48),
  frame(3.088,'arc',.849,3.998,.986,2.13,-6.47,.63,1.01),
  frame(3.318,'dive',.37,2.94,1.14,1.903,-6.65,.38,1.51),
  frame(3.404,'dive',.396,2.84,1.152,1.869,-6.66,.41,1.48),
  frame(3.76,'slam',.299,.7,1.31,.254,-7.898,.21),frame(4.08,'apex',.14,1.72,1.37,.53,-7.93,.104),
  frame(4.47,'idle',-.4,1.17,1.3,.289,-7.844,.062),frame(5.1,'idle',-1.03,1.24,1.03,1.15,-6.283)
],[[.22,'charge',-.94,1.6],[.982,'launch',.265,1.597],[1.29,'rush',.31,2.751,1.2],[1.776,'fist',.84,3.28,1.25,-1],[2.006,'rush',-.29,2.981,1.2,-1],[2.551,'fist',-1.03,2.616,1.19],[2.73,'rush',-.336,2.861],[3.318,'smash',1.12,2.16,1.21],[3.76,'floor',1.272,.058,1.6]])
const noEscape=action('No Escape',[
  frame(.32,'grab',-.91,1.148,1.03,1.15,0,0,1.03,[-.882,1.721,1.36,.648,.041]),
  frame(.82,'grab',-.785,1.17,.832,1.15,0,0,1.02,[-.794,1.719,1.196,.704,.057]),
  frame(1.04,'reach',-.352,1.149,.552,1.115,-.12,-.23,1.54,[.13,1.56,1.7,-.26,.06]),
  frame(1.28,'reach',-.35,1.249,.564,1.28,-.212,-.102,1.49,[.136,1.56,1.897,-.41,.067]),
  frame(1.534,'slam',-.302,.827,.984,.409,1.449,.127,1.33),
  frame(1.88,'raise',-.32,1.454,.279,3.038,2.96,.25,1.56),
  frame(2.187,'raise',-.32,1.725,.357,3.484,3.415,.14,1.48),
  frame(2.393,'raise',-.318,1.682,.306,3.266,3.124,.364,1.48),
  frame(2.643,'drag',-.323,.857,1.28,.265,4.693,.12,1.41,[.46,.62,1.97,.25,.01]),
  frame(2.938,'drag',-.324,.848,1.26,.279,4.7,.15,1.44,[.472,.62,2.16,.41,.05]),
  frame(3.209,'drag',-.58,.794,1.053,.415,4.336,.39),
  frame(3.435,'fling',-.109,.945,1.334,1.35,5.3,.26,1.426),
  frame(3.754,'fling',.014,.957,2.479,.665,7.06,-.5),
  frame(3.968,'guard',-.171,1.105,2.718,.29,7.88,.16),
  frame(4.356,'idle',-.719,1.193,2.59,.249,7.858,.082),
  frame(4.993,'idle',-1.03,1.24,1.03,1.15,6.283)
],[[.31,'charge',-.92,1.495],[1.042,'fist',.427,1.688,.8],[1.534,'floor',.43,.04,.77],[1.827,'launch',.27,2.489,.8],[2.393,'burst',.252,2.537],[2.643,'floor',1.23,.064,1.38],[3.435,'rush',1.17,.87],[3.968,'floor',2.6,.08,1.1]])
const ultimate=action('Conquerer',[
  frame(.289,'idle',-1.09,1.21,1.03,1.15,0,0,.87,[-.99,1.886,.774,.067,-.158]),
  frame(1.037,'guard',-1.09,1.228,1.03,1.15,0,0,1.001,[-.952,1.88,.696,.245,-.138]),
  frame(1.31,'curl',-.77,.68,.87),
  frame(1.615,'high',-.212,3.751,.79,1.147,0,0,1.37),
  frame(1.81,'crash',.388,2.857,.785,1.162,-.07,.43,1.57),
  frame(2.118,'slam',.119,.68,.882,.266,1.59,.165,1.354),
  frame(2.383,'kneel',.132,.729,1.04,.287,1.607,.119),
  frame(2.754,'reach',.106,1.67,1.071,1.735,-.322,-.104,1.51),
  frame(3.148,'reach',.153,3.243,1.122,3.344,-.19,-.21,1.51,[.65,3.643,2.534,.17,.473]),
  frame(3.756,'carry',.1,4.42, .795,3.931,-.768,-.141,1.57,[.282,4.14,2.56,.12,-.11]),
  frame(4.69,'carry',.81,4.74,1.485,4.247,-.832,-.138,1.57,[1.042,4.47,2.35,.271,.205]),
  frame(5.63,'carry',1.736,4.22,2.406,3.697,-.78,-.156,1.57,[1.957,4.046,2.43,-.112,-.163]),
  frame(6.074,'reach',1.9,3.905,2.882,4.016,-.149,-.283,1.51,[2.405,3.928,3.05,-.206,-.14]),
  frame(6.41,'fling',1.851,3.67,2.968,3.186,-.31,.486,1.35),
  frame(6.91,'idle',1.83,3.15,2.941,.292,-1.6,.227),
  frame(7.396,'armsUp',1.73,2.74,2.933,.269,-1.59,.12,1.14,[1.871,3.466,.507,1.031,-.136]),
  frame(7.84,'armsUp',1.699,2.689,2.917,.278,-1.561,.096,1.08,[1.813,3.397,.496,.989,-.14]),
  frame(8.48,'armsUp',1.45,2.33,2.843,.27,-1.576,.031,1.24,[2.027,3.28,6.82,.138,-.075]),
  frame(8.904,'hurl',1.16,1.196,2.83,.28,-1.577,.073,1.366),
  frame(9.193,'hurl',1.074,.96,2.793,.278,-1.57,.018,1.41),
  frame(9.623,'guard',.704,1.171,2.956,.324,-1.66,.16),
  frame(10.189,'idle',-.421,1.19,2.671,.283,-1.572,.076),home(10.91)
],[[.286,'charge',-1,1.55],[1.35,'floor',-.657,.031,1.55],[1.824,'smash',.738,1.808,.934],[2.118,'floor',.762,.059,1.7],[2.76,'launch',1.027,2.36],[3.8,'rush',.31,4.56,1.52],[4.03,'flash',2.121,4.62],[4.744,'flash',2.66,4.78],[5.455,'flash',3.35,4.569],[6.912,'floor',2.95,.056,1.22],[7.311,'charge',1.7,3.127],[9.16,'crush',2.81,.069,2.3]],false,true)

export const specials=[pound(false),thoom(false),rise(false),pound(true),thoom(true),rise(true),pinball,noEscape,ultimate]

function strike(name:string,wind:Pose,hit:Pose,y:number,mode:'straight'|'lift'|'down'|'air'|'butt'|'tremor',hold=0){
  const aerial=wind==='apex'||wind==='recoil'||wind==='fall'
  const power=hold>0?1.24:.85
  const t=.359+hold,low=y<.85
  const reach=mode==='butt'?.652:mode==='down'?.763:mode==='tremor'?1.091:.97
  const tx=.574, x=tx-reach
  const impactY=low?1.098:aerial?1.798:1.116
  const sy=aerial?2.006:low?.724:.989
  const lift=mode==='lift',down=mode==='down'||mode==='butt'
  const events:Impact[]=[[t,mode==='tremor'?'floor':lift?'launch':'fist',tx-.118,mode==='tremor'?.072:impactY+(low?.026:.445),power]]
  if(hold)events.unshift([.214,'charge',-.782,sy+.358,.68])
  const keys=[frame(.215,wind,-.764,mode==='tremor'?1.327:sy,tx,impactY),frame(t-.129,wind,-.77,mode==='tremor'?1.321:sy,tx,impactY),
    frame(t,hit,x,y,tx,impactY,-.105,-.356,1.327),frame(t+.081,hit,x,y,tx,impactY,-.15,-.422,1.327)]
  if(lift){
    keys.push(frame(t+.315,'high',-.153,1.677,.868,2.665,-1.26,.237),
      frame(t+.541,'apex',-.15,1.569,1.21,2.36,-3.89,.233),frame(t+.922,'idle',-.614,1.17,1.192,.693,-5.994,.349),frame(t+1.351,'idle',-1.03,1.24,1.03,1.15,-6.283))
  }else if(down||hold){
    keys.push(frame(t+.304,down?'kneel':'guard',-.246,down?.726:1.074,1.136,.284,-1.501,.142),
      frame(t+.635,'idle',-.577,1.18,1.305,mode==='butt'||mode==='tremor'?1.34:.29,-1.585,.14),home(t+1.182))
    events.push([t+.298,'floor',1.081,.073,power])
  }else keys.push(frame(t+.291,'guard',-.508,1.15,1.218,impactY+.063,-.495,-.4),home(t+.694))
  return action(name,keys,events)
}
export const normals=[
  action('Light combo',[start(.14),frame(.257,'jab',-.426,1.118,.523,1.156,-.124,-.27),
    frame(.313,'jab',-.412,1.119,.536,1.116,-.165,-.193),frame(.407,'cock',-.401,.953,.616),
    frame(.556,'cross',-.309,1.049,.77,1.148,-.275,-.312),frame(.623,'cross',-.299,1.068,.8,1.219,-.344,-.371),
    frame(.801,'curl',-.203,.734,.856),frame(.971,'hook',-.051,1.13,.939,1.183,-.219,-.373),
    frame(1.179,'apex',.068,1.442,1.42,1.546,-.611,-.544),frame(1.47,'guard',-.216,1.078,1.55,.722,.489,.68),home(1.974)
  ],[[.257,'fist',.389,1.64,.74],[.556,'fist',.628,1.589,.872],[.971,'launch',.797,1.573,1.193]]),
  strike('Knifehand','open','slice',.984,'straight'),
  strike('Heavy punch','cock','cross',1.042,'straight'),
  strike('Charged slice','open','slice',.938,'straight',.534),
  strike('Low jab','curl','low',.746,'straight'),
  strike('Hammerfist','arc','slam',.681,'tremor'),
  strike('Launcher','curl','rise',1.003,'lift'),
  strike('Charged quake','arc','slam',.662,'tremor',.476),
  strike('Air jab','apex','airjab',1.84,'air'),
  strike('Air slice','apex','airslice',1.796,'air'),
  strike('Air hammer','fall','smash',1.914,'down'),
  strike('Headbutt','recoil','butt',1.968,'butt'),
  strike('Diving hammer','fall','smash',1.768,'down',.375)
]
