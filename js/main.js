import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { simulate } from './physics.js';

const $ = s => document.querySelector(s);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screens = ['#front','#sceneScreen','#cardsScreen','#ending'];
function showScreen(sel){screens.forEach(s=>$(s).classList.toggle('active',s===sel));}
function setText(id,value){$(id).textContent=value;}
function fillLetter(data){setText('#letterTitle',data.title);$('#letterBody').replaceChildren(...data.paragraphs.map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));$('#letterModal').classList.remove('hidden');}

// Populate all editable copy from content.js.
setText('#frontTitle',CONTENT.frontTitle);setText('#frontSubtitle',CONTENT.frontSubtitle);setText('#openBtn',CONTENT.openButton);
setText('#promptNext',CONTENT.next);setText('#shotTitle',CONTENT.shotTitle);setText('#shotText',CONTENT.shotPrompt);setText('#hitBtn',CONTENT.hitButton);
setText('#letterClose',CONTENT.closeLetter);setText('#letterDone',CONTENT.closeLetter);setText('#payoffTitle',CONTENT.payoffTitle);setText('#payoffNext',CONTENT.next);
setText('#finalNoteTitle',CONTENT.finalNoteTitle);setText('#finalNote',CONTENT.finalNote);setText('#cardsTitle',CONTENT.cardsTitle);setText('#cardsIntro',CONTENT.cardsIntro);
setText('#endingTitle',CONTENT.endingTitle);setText('#endingMessage',CONTENT.endingMessage);setText('#replay',CONTENT.replay);

let scene, camera, renderer, table, house, bungalow, speaker, cue, stars, raycaster, pointer;
let phase='front', globeTarget=null, cardOpened=new Set(), youtubePlayer=null, ytReady=false, musicAttempted=false;
let aimAngle=0, aimStartX=0, dragging=false, shotRunning=false, animating=false;
const radius=.0285, pocket=new THREE.Vector3(0,.003,0);
const houseHome=new THREE.Vector3(.163,.029,-.163), bungalowHome=new THREE.Vector3(.396,.029,-.396);
const lineGroup=new THREE.Group();
const clock=new THREE.Clock();

function setProgress(v,label){$('#progressFill').style.width=`${v}%`;setText('#loadLabel',label);}
function initScene(){
 scene=new THREE.Scene();scene.background=new THREE.Color('#172720');scene.fog=new THREE.FogExp2('#172720',.62);
 camera=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.01,30);camera.position.set(.83,.73,.85);camera.lookAt(.29,.01,-.29);
 renderer=new THREE.WebGLRenderer({canvas:$('#world'),antialias:innerWidth>600,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
 scene.add(new THREE.HemisphereLight('#e8e2cf','#18241e',1.65));const key=new THREE.DirectionalLight('#ffe2ae',3.1);key.position.set(.25,.9,.45);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key);const fill=new THREE.PointLight('#d7e4dc',1.8,2);fill.position.set(.7,.5,-.55);scene.add(fill);
 // A dark winter backdrop hides the open edges of the supplied corner model.
 const bg=new THREE.Mesh(new THREE.SphereGeometry(5,32,20),new THREE.MeshBasicMaterial({color:'#172720',side:THREE.BackSide}));scene.add(bg);
 const ground=new THREE.Mesh(new THREE.CircleGeometry(4,64),new THREE.MeshBasicMaterial({color:'#1a2a23'}));ground.rotation.x=-Math.PI/2;ground.position.y=-.22;scene.add(ground);
 const bokeh=new THREE.Group();for(let i=0;i<70;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.004+Math.random()*.006,6,6),new THREE.MeshBasicMaterial({color:i%3===0?'#d6b878':'#b5c9b5',transparent:true,opacity:.16+Math.random()*.2}));m.position.set((Math.random()-.5)*2.8,.12+Math.random()*1.2,-.8-Math.random()*1.8);bokeh.add(m);}scene.add(bokeh);
 const starGeo=new THREE.BufferGeometry(),positions=[];for(let i=0;i<210;i++)positions.push((Math.random()-.5)*2.4,.08+Math.random()*1.6,-.7-Math.random()*2);starGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:'#f5ead5',size:.008,transparent:true,opacity:.65}));scene.add(stars);
 raycaster=new THREE.Raycaster();pointer=new THREE.Vector2();scene.add(lineGroup);
}
function addModel(gltf, name){const root=gltf.scene;root.name=name;root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.DoubleSide;if(o.material.transparent)o.material.depthWrite=false;}}});scene.add(root);return root;}
function loadGLB(name,progress){return new Promise((resolve,reject)=>new GLTFLoader().load(`assets/models/${name}.glb`,g=>{progress?.();resolve(g);},undefined,reject));}
// One fixed viewing angle (from the sketch). Each step only moves the camera back along the pocket line.
const U=new THREE.Vector3(1,0,-1).normalize(), FWD=U.clone().multiplyScalar(-Math.cos(.69)).setY(-Math.sin(.69));
const along=s=>U.clone().multiplyScalar(s).setY(.204);
const VIEW={globe1:along(.5),globe2:along(.7),shot:along(.76),speaker:new THREE.Vector3(.36,.08,.012).addScaledVector(FWD,-.3),pocket:new THREE.Vector3(0,0,0).addScaledVector(FWD,-.3)};
function lens(){camera.aspect=innerWidth/innerHeight;camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.max(.96,.52/camera.aspect)));if(phase==='aim'||phase==='shot')camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.07,innerWidth,innerHeight);else camera.clearViewOffset();camera.updateProjectionMatrix();}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function tween(ms,fn){return new Promise(done=>{const t0=performance.now();(function step(now){const t=Math.min(1,Math.max(0,(now-t0)/ms));fn(t);if(t<1)requestAnimationFrame(step);else done();})(t0);});}
function goView(end,ms=1100){const from=camera.position.clone();return tween(reducedMotion?300:ms,t=>camera.position.lerpVectors(from,end,t*t*(3-2*t)));}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);if(stars)stars.rotation.y+=dt*.008;if(renderer&&scene)renderer.render(scene,camera);}
function clearAim(){for(const c of [...lineGroup.children]){c.geometry.dispose();c.material.dispose();lineGroup.remove(c);}}
function addLine(points,color){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color,dashSize:.014,gapSize:.008,depthTest:false}));line.computeLineDistances();line.renderOrder=5;lineGroup.add(line);}
function addRing(p,color){const m=new THREE.Mesh(new THREE.RingGeometry(radius*.88,radius,40),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.8}));m.rotation.x=-Math.PI/2;m.position.set(p.x,.004,p.z);m.renderOrder=5;lineGroup.add(m);}
const idealAngle=Math.atan2(houseHome.z-bungalowHome.z,houseHome.x-bungalowHome.x);
let aimOffset=.14, plan=null;
const toV=(p,y=.004)=>new THREE.Vector3(p[0],y,p[1]);
function placeCue(gap){const d=new THREE.Vector3(Math.cos(aimAngle),0,Math.sin(aimAngle));cue.scale.setScalar(.22);cue.position.copy(bungalowHome).addScaledVector(d,-(radius+gap)).setY(.035);cue.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.negate().setY(.12).normalize());}
function updateAim(){clearAim();aimAngle=idealAngle+aimOffset;plan=simulate(aimAngle,[bungalowHome.x,bungalowHome.z],[houseHome.x,houseHome.z]);
 addLine(plan.frames.map(f=>toV(f[0])),0xffffff);addLine(plan.frames.map(f=>toV(f[1])),0xf0c46a);
 if(plan.contact)addRing(toV(plan.contact),0xffffff);const end=plan.frames.at(-1);addRing(toV(end[0]),0xffffff);if(!plan.potted)addRing(toV(end[1]),0xf0c46a);
 placeCue(.014);const good=plan.potted;$('#aimStatus').className='aim-status '+(good?'good':'bad');setText('#aimStatus',good?CONTENT.aimReady:CONTENT.aimNotReady);$('#hitBtn').disabled=!good||shotRunning;}
async function startShot(){if(!plan?.potted||shotRunning)return;shotRunning=true;phase='shot';$('#hitBtn').disabled=true;clearAim();$('#aimPanel').classList.add('hidden');
 await tween(450,t=>placeCue(.014+.05*t));await wait(150);await tween(110,t=>placeCue(.064*(1-t*t)));
 // The cue has now touched globe 2; only from here do the globes move.
 setTimeout(()=>cue.visible=false,300);
 let dropped=false;const {frames,dt,potIndex}=plan;
 await tween((frames.length-1)*dt*1000,t=>{const i=Math.round(t*(frames.length-1));bungalow.position.copy(toV(frames[i][0],.029));if(i<potIndex)house.position.copy(toV(frames[i][1],.029));else if(!dropped){dropped=true;dropHouse();}});
 if(!dropped){dropped=true;dropHouse();}}
async function dropHouse(){goView(VIEW.pocket,600);const from=house.position.clone();const G=.9,floor=-.106;const T=Math.sqrt(2*(from.y-floor)/G);
 await tween(T*1000,t=>{const s=t*T,k=Math.min(1,t*1.6);house.position.set(from.x*(1-k),from.y-.5*G*s*s,from.z*(1-k));house.rotation.x=-.9*t;});
 await tween(260,t=>house.position.y=floor+Math.sin(Math.PI*t)*.012);await wait(500);
 $('#snowOverlay').classList.add('on');if(!reducedMotion){document.body.classList.add('shake');setTimeout(()=>document.body.classList.remove('shake'),700);}
 await wait(2200);$('#payoff').classList.remove('hidden');}
function beginCards(){showScreen('#cardsScreen');const grid=$('#cardsGrid');grid.replaceChildren();cardOpened.clear();CONTENT.cards.forEach((card,i)=>{const btn=document.createElement('button');btn.className='memory-card';btn.style.animationDelay=`${.6+i*.35}s`;btn.type='button';btn.setAttribute('aria-label',`Open card ${i+1}`);const img=document.createElement('img');img.src=card.image;img.alt='';img.onerror=()=>{const ph=document.createElement('div');ph.className='missing';ph.textContent='✦';img.replaceWith(ph);};const title=document.createElement('span');title.textContent=card.title;btn.append(img,title);btn.addEventListener('click',()=>{openCard(i,card,btn);});grid.append(btn);});refreshCardsNext();}
function openCard(i,card,btn){const modal=$('#letterModal');fillLetter({title:card.title,paragraphs:[card.message]});$('#letterDone').onclick=()=>{modal.classList.add('hidden');cardOpened.add(i);btn.classList.add('opened');refreshCardsNext();};}
function refreshCardsNext(){const all=cardOpened.size===CONTENT.cards.length;$('#cardsNext').classList.toggle('hidden',!all);setText('#cardsNext',CONTENT.next);}
function setupYouTube(){const raw=CONTENT.musicUrl.replace(/[\[\]\s]/g,'');const placeholder='[paste youtube link of music here]';if(!raw||raw===placeholder){setText('#musicState',CONTENT.musicMissing);$('#playMusic').disabled=true;return;}
 const id=parseYouTubeId(raw);if(!id){setText('#musicState','That link does not look like a YouTube video. You can continue.');$('#playMusic').disabled=true;return;}
 window.onYouTubeIframeAPIReady=()=>{ytReady=true;youtubePlayer=new YT.Player('youtubePlayer',{width:'200',height:'200',videoId:id,playerVars:{playsinline:1,rel:0,controls:1},events:{onReady:()=>setText('#musicState','Ready when you are.'),onError:()=>{setText('#musicState','Music could not load. You can continue.');$('#playMusic').disabled=true;}}});};
 if(window.YT&&window.YT.Player)window.onYouTubeIframeAPIReady();
}
function parseYouTubeId(url){try{const u=new URL(url);if(u.hostname.includes('youtu.be'))return u.pathname.slice(1).split('/')[0];if(u.hostname.includes('youtube.com')){if(u.pathname==='/watch')return u.searchParams.get('v');const m=u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/);return m?.[2]||null;}return null;}catch{return null;}}
$('#playMusic').addEventListener('click',()=>{musicAttempted=true;if(youtubePlayer?.playVideo){youtubePlayer.playVideo();setText('#musicState','Music is playing.');}else setText('#musicState',CONTENT.musicMissing);$('#promptNext').classList.remove('hidden');});
$('#openBtn').addEventListener('click',()=>{showScreen('#sceneScreen');phase='music';setText('#promptTitle',CONTENT.musicTitle);setText('#promptText',CONTENT.musicPrompt);$('#musicControls').classList.remove('hidden');$('#promptNext').classList.add('hidden');$('#promptPanel').classList.remove('hidden');goView(VIEW.speaker);setStep(1);});
function setStep(n){setText('#stepLabel',String(n).padStart(2,'0')+' / 08');}
$('#promptNext').addEventListener('click',()=>{if(phase==='music'){phase='house';$('#promptPanel').classList.add('hidden');$('#tapHint').classList.remove('hidden');setText('#tapHint',CONTENT.globeOnePrompt);goView(VIEW.globe1);setStep(2);}else if(phase==='houseDone'){phase='bungalow';$('#promptPanel').classList.add('hidden');$('#tapHint').classList.remove('hidden');setText('#tapHint',CONTENT.globeTwoPrompt);goView(VIEW.globe2);setStep(3);}else if(phase==='bungalowDone'){phase='aim';$('#promptPanel').classList.add('hidden');$('#tapHint').classList.add('hidden');$('#aimPanel').classList.remove('hidden');lens();goView(VIEW.shot);cue.visible=true;updateAim();setStep(4);}});
async function onCanvasTap(e){if((phase!=='house'&&phase!=='bungalow')||animating)return;const r=renderer.domElement.getBoundingClientRect();pointer.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);raycaster.setFromCamera(pointer,camera);const target=phase==='house'?house:bungalow;if(!raycaster.intersectObject(target,true).length)return;
 animating=true;$('#tapHint').classList.add('hidden');const home=target.position.clone();
 await tween(1100,t=>{const a=Math.sin(Math.PI*t),w=Math.sin(t*44);target.position.set(home.x+w*a*.007,home.y+a*.012,home.z+w*a*.007);target.rotation.z=w*a*.22;});
 target.position.copy(home);target.rotation.z=0;
 $('#snowOverlay').classList.add('on');await wait(1800);
 fillLetter(phase==='house'?CONTENT.letters.house:CONTENT.letters.bungalow);
 $('#letterDone').onclick=$('#letterClose').onclick=()=>{$('#letterModal').classList.add('hidden');$('#snowOverlay').classList.remove('on');animating=false;phase=phase==='house'?'houseDone':'bungalowDone';$('#promptPanel').classList.remove('hidden');$('#musicControls').classList.add('hidden');setText('#promptTitle',phase==='houseDone'?CONTENT.letters.house.title:CONTENT.letters.bungalow.title);setText('#promptText','');$('#promptNext').classList.remove('hidden');};}
$('#world').addEventListener('pointerup',onCanvasTap);
$('#letterClose').onclick=()=>$('#letterModal').classList.add('hidden');
$('#hitBtn').addEventListener('click',startShot);$('#payoffNext').addEventListener('click',()=>{$('#payoff').classList.add('hidden');beginCards();setStep(7);});$('#cardsNext').addEventListener('click',()=>{showScreen('#ending');$('#snowOverlay').classList.remove('on');setStep(8);});$('#replay').addEventListener('click',()=>location.reload());
$('#world').addEventListener('pointerdown',e=>{if(phase!=='aim'||shotRunning)return;dragging=true;aimStartX=e.clientX-aimOffset/.0015;$('#world').setPointerCapture?.(e.pointerId);});$('#world').addEventListener('pointermove',e=>{if(!dragging||phase!=='aim')return;aimOffset=Math.max(-.35,Math.min(.35,(e.clientX-aimStartX)*.0015));updateAim();});window.addEventListener('pointerup',()=>dragging=false);
$('#cardsNext').classList.add('hidden');

async function boot(){initScene();setupYouTube();const names=['table_corner','speaker','globe_house','globe_bungalow','candy_cue'];let done=0;const loaded={};for(const n of names){loaded[n]=await loadGLB(n,()=>{done++;setProgress(10+done*16,`Loading ${n.replaceAll('_',' ')}…`);});}
 table=addModel(loaded.table_corner,'table');speaker=addModel(loaded.speaker,'speaker');house=addModel(loaded.globe_house,'house globe');bungalow=addModel(loaded.globe_bungalow,'bungalow globe');cue=addModel(loaded.candy_cue,'candy cue');
 house.position.copy(houseHome);bungalow.position.copy(bungalowHome);cue.visible=false;camera.position.copy(VIEW.speaker);camera.rotation.order='YXZ';camera.rotation.set(-.69,3*Math.PI/4,0);lens();
 // Verified model coordinates: table felt is Y=0, pocket at origin, playable felt toward +X/-Z.
 setProgress(100,'Almost ready');$('#loader').classList.add('hidden');$('#app').classList.remove('hidden');showScreen('#front');animate();
}
window.addEventListener('resize',()=>{if(!camera||!renderer)return;lens();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));});
boot().catch(err=>{console.error(err);setText('#loadLabel','Could not load the 3D models. Check that assets/models is uploaded.');});
