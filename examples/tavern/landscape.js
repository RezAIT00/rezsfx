// A tiny hand-drawn landscape. The scene is deliberately independent of game logic.
{
  const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
  let seed=12;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  function polygon(points,color){
    g.fillStyle=color;g.beginPath();
    for(const [x,y] of points)g.lineTo(x,y);
    g.closePath();g.fill();
  }
  const sky=g.createLinearGradient(0,0,0,420);
  sky.addColorStop(0,'#344e5b');sky.addColorStop(1,'#afada0');rect(0,0,1200,460,sky);
  function glow(x,y,size,color){
    const light=g.createRadialGradient(x,y,0,x,y,size);
    light.addColorStop(0,color);light.addColorStop(1,'transparent');
    rect(x-size,y-size,2*size,2*size,light);
  }
  glow(335,128,192,'#ffebbf88');
  g.fillStyle='#f5e9c9';g.beginPath();g.arc(335,128,45,0,Math.PI*2);g.fill();
  for(let i=0;i<195;i++)rect(rnd()*1200,rnd()*240,30+rnd()*185,rnd()*6,'#adb7b824');
  function pine(x,y,h,color){
    rect(x-h*.013,y-h*.75,h*.026,h*.75,color);
    for(let i=0;i<8;i++){
      const pos=y-h+i*h*.093,w=h*(.046+i*.011);
      polygon([[x,pos],[x-w,pos+h*.27],[x,pos+h*.23],[x+w,pos+h*.27]],color);
    }
  }
  for(let row=0;row<3;row++){
    const color=['#52676a','#384f55','#273c43'][row];
    for(let x=-20;x<1240;x+=5+rnd()*20){
      const y=320+row*28,h=35+rnd()*130+Math.abs(x-485)*.16;
      pine(x,y,h,color);
    }
    rect(0,318+row*28,1200,200,color);
  }
  polygon([[0,328],[230,363],[730,334],[1200,300],[1200,460],[0,460]],'#192c33');
  polygon([[660,350],[735,350],[590,407],[780,460],[350,460],[530,402]],'#6b736d');
  for(let i=0;i<1500;i++)rect(rnd()*1200,360+rnd()*115,2+45*rnd(),1+rnd()*2,'#0c252954');
  rect(514,228,433,126,'#2b2421');rect(823,90,43,120,'#211d20');rect(819,86,51,12,'#342d29');
  polygon([[470,240],[554,131],[902,131],[994,240]],'#171c20');
  for(let i=0;i<15;i++)rect(550-i*5,135+i*7,357+i*10,2,'#48504a');
  polygon([[564,350],[564,208],[679,61],[794,208],[794,350]],'#3e3027');
  for(let i=0;i<22;i++)rect(564+i*11,213,4,139,'#271e19');
  polygon([[523,232],[679,38],[835,232],[803,232],[679,85],[555,232]],'#151c1e');
  polygon([[523,232],[679,38],[835,232],[679,53]],'#887655');
  for(const y of [210,230,336])rect(563,y,234,10,'#1e1d1b');
  rect(633,251,96,104,'#171817');rect(650,260,62,94,'#915225');
  for(const [x,y] of [[661,148],[582,263],[735,263],[849,260],[904,260],[519,260]]){
    glow(x+18,y+22,84,'#ec8b2d88');rect(x,y,37,46,'#ffce71');
    rect(x+16,y,5,46,'#452c1d');rect(x,y+21,37,4,'#452c1d');
  }
  glow(681,331,102,'#ffae414f');rect(663,263,2,90,'#ffca67');rect(650,349,62,6,'#ffca67');
  for(let i=0;i<72;i++)rect(657+rnd()*55-i*1.62,353+i*1.08,rnd()*42,1+rnd()*2,'#ffd78255');
  for(const [x,h] of [[16,464],[92,498],[218,326],[290,198],[1020,282],[1117,475],[1202,548]])pine(x,398,h,'#102328');
  for(let i=0;i<4800;i++)rect(rnd()*1200,rnd()*460,1+rnd()*3,1+rnd()*2,'#fff6d208');
  const art=document.createElement('canvas');art.width=1200;art.height=460;art.getContext('2d').drawImage(canvas,0,0);
  const drops=Array.from({length:240},()=>[rnd()*1300,rnd()*500,7+rnd()*23]);
  function render(t){
    g.drawImage(art,0,0);g.beginPath();g.strokeStyle='#c3d6de45';g.lineWidth=1.1;
    for(const [x,y,h] of drops){
      const v=(t*.044*h+y)%500;
      g.moveTo(x-v*.16,v);g.lineTo(x-v*.16-h*.16,v+h);
    }
    g.stroke();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(render);
  }
  render(0);
}
