// Listen to the same Web Audio events the exported game produces.
(()=>{
  const $=id=>document.getElementById(id);
  const labels={openDoor:'Open door',closeDoor:'Close door','door:knock':'Knock',
    step:'Wooden step',pullChair:'Pull chair',laugh:'Laughter',pourAle:'Pour ale',
    payCoin:'Pay coin',setTankard:'Set down tankard'};
  const beds=new Map(['roomTone','hearth','rain'].map((id,i)=>[id,$('beds').children[i]]));
  const showState=()=>{
    const {muted,state,lastError,active,pending}=RezSFX.stats();
    const live=!muted&&state==='running'&&active.length>0;
    $('state').textContent=muted?'Silent':lastError?'Audio error':live?'Playing':pending.length?'Loading':'Waiting';
    $('state').dataset.live=String(live);
    for(const [id,item] of beds)item.classList.toggle('on',live&&active.includes(id));
    if(lastError&&!muted)$('hint').textContent='A sound failed to load. Check your connection and try again.';
  };
  function compare(scored){
    RezSFX.mute(!scored);
    $('scored').setAttribute('aria-pressed',String(scored));
    $('silent').setAttribute('aria-pressed',String(!scored));
    $('hint').textContent=scored?'Play the game to hear the cues. Switch to Original to compare with the silent game.':
      'The original game is silent. Switch to Scored at any point to hear the same scene with sound.';
    showState();
  }
  $('silent').onclick=()=>compare(false);
  $('scored').onclick=()=>compare(true);
  window.addEventListener('rezsfx:play',({detail})=>{
    showState();
    const {id,file,loop}=detail;
    if(loop||RezSFX.stats().muted)return;
    const row=document.createElement('div'),label=document.createElement('b'),take=document.createElement('time');
    row.className='log';
    label.textContent=labels[id]??id;
    take.textContent='Take '+file.match(/-(\d+)\.wav$/)[1].padStart(2,'0');
    row.append(label,take);
    const feed=$('events');
    feed.querySelector('.empty')?.remove();feed.prepend(row);
    if(feed.children.length>3)feed.lastElementChild.remove();
  });
  setInterval(showState,600);
  let timer;
  $('copy').onclick=async()=>{
    const code=$('copy').querySelector('code');
    const text=code.textContent;
    if(timer)return;
    try{
      await navigator.clipboard.writeText(text);
      code.textContent='Command copied';
      timer=setTimeout(()=>{code.textContent=text;timer=null},1500);
    }catch{
      const range=document.createRange();range.selectNodeContents(code);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    }
  };
})();
