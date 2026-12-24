import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = s => document.querySelector(s);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screens = ['#front','#sceneScreen','#cardsScreen','#ending'];
function showScreen(sel){screens.forEach(s=>$(s).classList.toggle('active',s===sel));}
// Any "[paste ...]" text left in content.js is hidden instead of being shown to the visitor.
const clean=v=>String(v??'').replace(/\[paste[^\]]*\]/gi,'').trim();
function setText(id,value){$(id).textContent=clean(value);}
function fillLetter(data){setText('#letterTitle',data.title);$('#letterBody').replaceChildren(...data.paragraphs.map(clean).filter(Boolean).map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));$('#letterModal').classList.remove('hidden');}

// Populate all editable copy from content.js.
setText('#frontTitle',CONTENT.frontTitle);setText('#frontSubtitle',CONTENT.frontSubtitle);setText('#openBtn',CONTENT.openButton);
setText('#promptNext',CONTENT.next);setText('#shotTitle',CONTENT.shotTitle);setText('#shotText',CONTENT.shotPrompt);setText('#hitBtn',CONTENT.hitButton);
setText('#letterClose',CONTENT.closeLetter);setText('#letterDone',CONTENT.closeLetter);setText('#payoffTitle',CONTENT.payoffTitle);setText('#payoffNext',CONTENT.next);
setText('#finalNoteTitle',CONTENT.finalNoteTitle);setText('#finalNote',CONTENT.finalNote);setText('#cardsTitle',CONTENT.cardsTitle);setText('#cardsIntro',CONTENT.cardsIntro);
setText('#endingTitle',CONTENT.endingTitle);setText('#endingMessage',CONTENT.endingMessage);setText('#replay',CONTENT.replay);setText('#playMusic',CONTENT.play);

let scene, camera, renderer, table, house, bungalow, speaker, cue, stars, raycaster, pointer;
let phase='front', globeTarget=null, cardOpened=new Set(), youtubePlayer=null, ytReady=false, musicAttempted=false;
let aimAngle=0, aimStartX=0, dragging=false, shotRunning=false, animating=false;
const radius=.0285, pocket=new THREE.Vector3(0,.003,0);
const houseHome=new THREE.Vector3(.145,.029,-.145), bungalowHome=new THREE.Vector3(.335,.029,-.335);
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
 // Same soft lights and snow behind the speaker, which is now viewed from the other side.
 const backdrop=bokeh.clone();backdrop.position.z=2.3;scene.add(backdrop);const farStars=stars.clone();farStars.position.z=3.3;scene.add(farStars);
 const front=new THREE.PointLight('#ffe6bd',.35,1.2);front.position.set(.24,.32,-.28);scene.add(front);
 raycaster=new THREE.Raycaster();pointer=new THREE.Vector2();scene.add(lineGroup);
}
function addModel(gltf, name){const root=gltf.scene;root.name=name;root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.DoubleSide;if(o.material.transparent)o.material.depthWrite=false;}}});scene.add(root);return root;}
function loadGLB(name,progress){return new Promise((resolve,reject)=>new GLTFLoader().load(`assets/models/${name}.glb`,g=>{progress?.();resolve(g);},undefined,reject));}
// Camera moves: position, look-at point and vertical screen shift glide together.
const lookPoint=new THREE.Vector3(.29,.01,-.29);let viewShift=0,cameraMove=0;
function applyShift(y){viewShift=y;if(Math.abs(y)<.5)camera.clearViewOffset();else camera.setViewOffset(innerWidth,innerHeight,0,y,innerWidth,innerHeight);}
function moveCamera(end,target,shift=0){const id=++cameraMove,from=camera.position.clone(),fromLook=lookPoint.clone(),fromShift=viewShift,start=performance.now(),duration=reducedMotion?350:1100;
 const lift=from.z*end.z<0||(from.z<0)!==(end.z<0)?.16:0; // arc over the speaker rather than through it
 function step(now){if(id!==cameraMove)return;const t=Math.max(0,Math.min(1,(now-start)/duration)),e=t*t*(3-2*t);camera.position.lerpVectors(from,end,e);camera.position.y+=Math.sin(Math.PI*e)*lift;lookPoint.lerpVectors(fromLook,target,e);camera.lookAt(lookPoint);applyShift(fromShift+(shift-fromShift)*e);if(t<1)requestAnimationFrame(step);}requestAnimationFrame(step);}
function focusAt(pos,dist=.28){const dir=new THREE.Vector3(.7,.72,.8).normalize();moveCamera(pos.clone().addScaledVector(dir,dist),pos.clone());}
// The speaker's grille and dial face -Z, so the camera must stand on that side.
function frameSpeaker(){const box=new THREE.Box3().setFromObject(speaker),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
 const top=48,panelTop=$('#promptPanel').getBoundingClientRect().top,free=Math.max(110,panelTop-top-8),tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
 const dist=Math.max(size.y*1.2*innerHeight/(free*2*tan),size.x*1.5*innerHeight/(innerWidth*2*tan),.3);
 const dir=new THREE.Vector3(-.28,.3,-1).normalize();
 moveCamera(center.clone().addScaledVector(dir,dist),center,innerHeight/2-(top+free/2));}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);if(stars)stars.rotation.y+=dt*.008;if(renderer&&scene)renderer.render(scene,camera);}
function makeAimLine(a,b,color=0xd8bd83){const geom=new THREE.BufferGeometry().setFromPoints([a,b]);const mat=new THREE.LineDashedMaterial({color,dashSize:.012,gapSize:.007,transparent:true,opacity:.95});const line=new THREE.Line(geom,mat);line.computeLineDistances();lineGroup.add(line);return line;}
function clearAim(){while(lineGroup.children.length)lineGroup.remove(lineGroup.children[0]);}
function directionFromAngle(a){return new THREE.Vector3(Math.cos(a),0,Math.sin(a)).normalize();}
const idealDir=new THREE.Vector3().subVectors(houseHome,bungalowHome).setY(0).normalize();
const idealAngle=Math.atan2(idealDir.z,idealDir.x);
function evaluateAim(){const delta=Math.atan2(Math.sin(aimAngle-idealAngle),Math.cos(aimAngle-idealAngle));const good=Math.abs(delta)<.17;return {good,delta};}
function updateAim(){if(!bungalow||!house)return;clearAim();const {good,delta}=evaluateAim();const dir=directionFromAngle(aimAngle);const start=bungalow.position.clone().setY(.035);const target=house.position.clone().setY(.035);const rayEnd=start.clone().addScaledVector(dir,.15);makeAimLine(start,rayEnd,good?0x9fc89a:0xc58b77);
 // The second preview segment is the exact deterministic house-to-pocket path used by the shot.
 const housePath=pocket.clone().setY(.035);makeAimLine(target,housePath,0xe0c88e);
 const cueDir=dir.clone().negate();cue.scale.setScalar(.22);cue.position.copy(bungalow.position).addScaledVector(dir,-.035);cue.position.y=.045;cue.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),cueDir);
 $('#aimStatus').className='aim-status '+(good?'good':'bad');setText('#aimStatus',good?CONTENT.aimReady:CONTENT.aimNotReady);$('#hitBtn').disabled=!good||shotRunning;
}
function startShot(){if(!evaluateAim().good||shotRunning)return;shotRunning=true;$('#hitBtn').disabled=true;phase='shot';clearAim();const h0=house.position.clone(),b0=bungalow.position.clone();const b1=b0.clone().addScaledVector(directionFromAngle(aimAngle),.15);const h1=pocket.clone().setY(.029);const start=performance.now(),dur=reducedMotion?900:1800;function move(now){const t=Math.min(1,(now-start)/dur);const e=t*t*(3-2*t);bungalow.position.lerpVectors(b0,b1,e);house.position.lerpVectors(h0,h1,e);if(t<1)requestAnimationFrame(move);else{dropHouse();}}requestAnimationFrame(move);}
function dropHouse(){const start=performance.now(),from=house.position.clone(),scale=house.scale.clone(),dur=reducedMotion?180:420;function fall(now){const t=Math.min(1,(now-start)/dur);house.position.y=from.y-.12*t;house.scale.setScalar(1-.96*t);if(t<1)requestAnimationFrame(fall);else{house.visible=false;bungalowDone();}}requestAnimationFrame(fall);}
function bungalowDone(){const end=performance.now(),dur=reducedMotion?300:650;const from=bungalow.position.clone(),to=from.clone().addScaledVector(idealDir,.12);function settle(now){const t=Math.min(1,(now-end)/dur);bungalow.position.lerpVectors(from,to,t);if(t<1)requestAnimationFrame(settle);else{cue.visible=false;$('#snowOverlay').classList.add('on');$('#payoff').classList.remove('hidden');if(!reducedMotion){document.body.classList.add('shake');setTimeout(()=>document.body.classList.remove('shake'),450);}}}requestAnimationFrame(settle);}
function beginCards(){showScreen('#cardsScreen');const grid=$('#cardsGrid');grid.replaceChildren();cardOpened.clear();CONTENT.cards.forEach((card,i)=>{const btn=document.createElement('button');btn.className='memory-card';btn.type='button';btn.setAttribute('aria-label',`Open card ${i+1}`);const img=document.createElement('img');img.src=card.image;img.alt='';img.onerror=()=>{const ph=document.createElement('div');ph.className='missing';ph.textContent='✦';img.replaceWith(ph);};const title=document.createElement('span');title.textContent=card.title;btn.append(img,title);btn.addEventListener('click',()=>{openCard(i,card,btn);});grid.append(btn);});refreshCardsNext();}
function openCard(i,card,btn){const modal=$('#letterModal');fillLetter({title:card.title,paragraphs:[card.message]});$('#letterDone').onclick=()=>{modal.classList.add('hidden');cardOpened.add(i);btn.classList.add('opened');refreshCardsNext();};}
function refreshCardsNext(){const all=cardOpened.size===CONTENT.cards.length;$('#cardsNext').classList.toggle('hidden',!all);setText('#cardsNext',CONTENT.next);}
let wantsPlay=false;
function setupYouTube(){
 const id=parseYouTubeId(CONTENT.musicUrl);
 if(!id){setText('#musicState',CONTENT.musicMissing);$('#playMusic').disabled=true;return;}
 setText('#musicState','Loading the song…');
 const create=()=>{if(youtubePlayer)return;youtubePlayer=new YT.Player('youtubePlayer',{width:'200',height:'200',videoId:id,
  playerVars:{playsinline:1,rel:0,controls:1,loop:1,playlist:id},
  events:{
   onReady:()=>{ytReady=true;setText('#musicState','Ready when you are.');if(wantsPlay)playSong();},
   onStateChange:e=>{if(e.data===YT.PlayerState.PLAYING)setText('#musicState','Music is playing.');},
   onError:e=>{const el=$('#musicState');el.textContent=`This video cannot play here (error ${e.data}). `;const link=document.createElement('a');link.href=`https://youtu.be/${id}`;link.target='_blank';link.rel='noopener';link.textContent='Open it on YouTube';el.append(link);}
  }});};
 if(window.YT&&window.YT.Player)create();else window.onYouTubeIframeAPIReady=create;
}
function playSong(){youtubePlayer.playVideo();
 // Some phones (iPhone especially) only allow a tap on the video itself to start sound.
 setTimeout(()=>{if(youtubePlayer.getPlayerState?.()!==YT.PlayerState.PLAYING)setText('#musicState','If you hear nothing, tap ▶ on the video itself.');},2000);}
function parseYouTubeId(raw){
 // Finds the link even if it was pasted with [brackets], quotes or spaces around it.
 const found=String(raw).match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s\]]*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
 return found?found[1]:null;
}
$('#playMusic').addEventListener('click',()=>{musicAttempted=true;wantsPlay=true;if(ytReady)playSong();else setText('#musicState','Still loading the song…');});
$('#openBtn').addEventListener('click',()=>{showScreen('#sceneScreen');phase='music';setText('#promptTitle',CONTENT.musicTitle);setText('#promptText',CONTENT.musicPrompt);$('#musicControls').classList.remove('hidden');$('#promptNext').classList.remove('hidden');$('#promptPanel').classList.add('music');$('#promptPanel').classList.remove('hidden');frameSpeaker();setStep(1);});
function setStep(n){setText('#stepLabel',String(n).padStart(2,'0')+' / 08');}
$('#promptNext').addEventListener('click',()=>{if(phase==='music'){phase='house';$('#promptPanel').classList.remove('music');$('#promptPanel').classList.add('hidden');$('#tapHint').classList.remove('hidden');setText('#tapHint',CONTENT.globeOnePrompt);focusAt(house.position,.17);setStep(2);}else if(phase==='houseDone'){phase='bungalow';$('#promptPanel').classList.add('hidden');$('#tapHint').classList.remove('hidden');setText('#tapHint',CONTENT.globeTwoPrompt);focusAt(bungalow.position,.17);setStep(3);}else if(phase==='bungalowDone'){phase='aim';$('#promptPanel').classList.add('hidden');$('#tapHint').classList.add('hidden');$('#aimPanel').classList.remove('hidden');focusAt(new THREE.Vector3(.25,.02,-.25),.53);cue.visible=true;updateAim();setStep(4);}});
function onCanvasTap(e){if(phase!=='house'&&phase!=='bungalow')return;const r=renderer.domElement.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;raycaster.setFromCamera(pointer,camera);const target=phase==='house'?house:bungalow;if(!target)return;const hits=raycaster.intersectObject(target,true);if(hits.length){globeTarget=target;target.userData.home=target.position.clone();if(!reducedMotion){const orig=target.rotation.z;let t0=performance.now();function shake(t){const p=Math.min(1,(t-t0)/450);target.rotation.z=orig+Math.sin(p*40)*(1-p)*.13;if(p<1)requestAnimationFrame(shake);else target.rotation.z=orig;}requestAnimationFrame(shake);}$('#snowOverlay').classList.add('on');const data=phase==='house'?CONTENT.letters.house:CONTENT.letters.bungalow;fillLetter(data);$('#letterDone').onclick=()=>{$('#letterModal').classList.add('hidden');$('#snowOverlay').classList.remove('on');$('#tapHint').classList.add('hidden');phase=phase==='house'?'houseDone':'bungalowDone';$('#promptPanel').classList.remove('hidden');$('#musicControls').classList.add('hidden');setText('#promptTitle',phase==='houseDone'?CONTENT.letters.house.title:CONTENT.letters.bungalow.title);setText('#promptText',phase==='houseDone'?CONTENT.afterHouse:CONTENT.afterBungalow);$('#promptNext').classList.remove('hidden');};}}
$('#world').addEventListener('pointerup',onCanvasTap);
$('#letterClose').addEventListener('click',()=>$('#letterDone').click());
$('#hitBtn').addEventListener('click',startShot);$('#payoffNext').addEventListener('click',()=>{$('#payoff').classList.add('hidden');$('#snowOverlay').classList.remove('on');beginCards();setStep(7);});$('#cardsNext').addEventListener('click',()=>{showScreen('#ending');setStep(8);});$('#replay').addEventListener('click',()=>location.reload());
$('#world').addEventListener('pointerdown',e=>{if(phase!=='aim'||shotRunning)return;dragging=true;aimStartX=e.clientX;$('#world').setPointerCapture?.(e.pointerId);});$('#world').addEventListener('pointermove',e=>{if(!dragging||phase!=='aim')return;aimAngle=idealAngle+(e.clientX-aimStartX)*.006;aimAngle=Math.max(idealAngle-.5,Math.min(idealAngle+.5,aimAngle));updateAim();});window.addEventListener('pointerup',()=>dragging=false);
$('#cardsNext').classList.add('hidden');

async function boot(){initScene();setupYouTube();const names=['table_corner','speaker','globe_house','globe_bungalow','candy_cue'];let done=0;const loaded={};for(const n of names){loaded[n]=await loadGLB(n,()=>{done++;setProgress(10+done*16,`Loading ${n.replaceAll('_',' ')}…`);});}
 table=addModel(loaded.table_corner,'table');speaker=addModel(loaded.speaker,'speaker');house=addModel(loaded.globe_house,'house globe');bungalow=addModel(loaded.globe_bungalow,'bungalow globe');cue=addModel(loaded.candy_cue,'candy cue');
 house.position.copy(houseHome);bungalow.position.copy(bungalowHome);cue.visible=false;
 // Verified model coordinates: table felt is Y=0, pocket at origin, playable felt toward +X/-Z.
 setProgress(100,'Almost ready');$('#loader').classList.add('hidden');$('#app').classList.remove('hidden');showScreen('#front');animate();
}
window.addEventListener('resize',()=>{if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));if(phase==='music')frameSpeaker();else applyShift(viewShift);});
boot().catch(err=>{console.error(err);setText('#loadLabel','Could not load the 3D models. Check that assets/models is uploaded.');});
