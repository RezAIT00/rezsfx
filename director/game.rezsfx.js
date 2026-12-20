// An ordinary, silent browser game. All state changes work with or without audio.
let coins=3,inside=false;
function show(line,...choices){
  document.querySelector('p').textContent=line;
  const nav=document.querySelector('nav');
  nav.replaceChildren();
  for(const [label,action] of choices){
    const button=document.createElement('button');
    button.textContent=label;
    button.onclick=action;
    nav.appendChild(button);
  }
  document.querySelector('#coins').textContent=['No coins','One coin','Two coins','Three coins'][coins];
}
function start(){
  coins=3;inside=false;
  show('The last light on the north road is a crooked lantern. Someone is still awake.',
    ['Open the door',openDoor],['Knock twice',knock]);
}
function knock(){
  window.dispatchEvent((Reflect.get(globalThis,"RezSFX")?.tap ?? ((_,v)=>v))("door:knock",(new CustomEvent('door:knock',{detail:{pan:-.25}}))));
  setTimeout(()=>window.dispatchEvent((Reflect.get(globalThis,"RezSFX")?.tap ?? ((_,v)=>v))("door:knock",(new CustomEvent('door:knock',{detail:{pan:-.25,intensity:.7}})))),305);
  show('“Still open!” calls a voice from beyond the oak.',['Go inside',openDoor]);
}
function openDoor(){
  if(inside)return;
  ;Reflect.get(globalThis,"RezSFX")?.play("openDoor",{});inside=true;
  show('A fire burns low in the hearth. Three empty stools face the bar.',['Walk to the bar',()=>step(270)],['Head back out',closeDoor]);
}
function step(x){
  if(!inside)return;
  ;Reflect.get(globalThis,"RezSFX")?.play("step",{x});if(x>450)show('The innkeeper looks up. “Something to warm you?”',['Pull up a chair',pullChair],['Leave',closeDoor]);
  else {
    show('The boards give a little under your boots.');
    setTimeout(()=>step(x+100),410);
  }
}
function pullChair(){
  ;Reflect.get(globalThis,"RezSFX")?.play("pullChair",{});show('“One coin for a drink. A good story gets you one for free.”',
    ...(coins>0?[['Pay one coin',payCoin]]:[]),['Tell a tall tale',laugh]);
}
function payCoin(){
  if(coins<1)return;
  ;Reflect.get(globalThis,"RezSFX")?.play("payCoin",{});coins--;
  show('The coin spins to a stop. He reaches for the pitcher.',['Fill the mug',pourAle]);
}
function laugh(){
  ;Reflect.get(globalThis,"RezSFX")?.play("laugh",{});show('The innkeeper doubles over. “A dragon, you say? This one’s on me.”',['Fill the mug',pourAle]);
}
function pourAle(){
  ;Reflect.get(globalThis,"RezSFX")?.play("pourAle",{});show('Amber ale catches the firelight. For a moment, the road feels very far away.',['Set the tankard down',setTankard]);
}
function setTankard(){
  ;Reflect.get(globalThis,"RezSFX")?.play("setTankard",{});show('The storm is passing. A pale ribbon of dawn touches the hills.',['Leave the inn',closeDoor],['Stay a little longer',pullChair]);
}
function closeDoor(){
  ;Reflect.get(globalThis,"RezSFX")?.play("closeDoor",{});inside=false;
  show('The lantern sways behind you. The road turns east.',['Play again',start]);
}
start();
