const express=require("express"),http=require("http"),{Server}=require("socket.io"),fs=require("fs"),path=require("path"),QR=require("qrcode");
const app=express(),server=http.createServer(app),io=new Server(server);
app.use(express.static(path.join(__dirname,"public")));
const bank=JSON.parse(fs.readFileSync(path.join(__dirname,"public/questions.json"),"utf8"));
app.get("/api/qr",async(req,res)=>{const base=`${req.protocol}://${req.get("host")}`;const urls=[base+"/?mode=pk",base+"/?mode=solo",base+"/?mode=study"];res.json({urls,qr:await Promise.all(urls.map(u=>QR.toDataURL(u,{width:220,margin:1})))})});
const rooms=new Map(),makeCode=()=>Math.random().toString(36).slice(2,7).toUpperCase();
function pub(r){return {code:r.code,players:r.players.map(p=>({id:p.id,name:p.name,score:p.score,host:p.id===r.host})),started:r.started};}
function update(r){io.to(r.code).emit("room-update",pub(r));}
function next(r){if(r.i>=r.questions.length){r.started=false;io.to(r.code).emit("game-over",r.players.slice().sort((a,b)=>b.score-a.score));update(r);return;}const q=r.questions[r.i];io.to(r.code).emit("question",{number:r.i+1,total:r.questions.length,question:q.question,options:q.options});}
io.on("connection",s=>{
s.on("create-room",(d,cb)=>{let c;do{c=makeCode()}while(rooms.has(c));const r={code:c,host:s.id,players:[{id:s.id,name:(d.name||"房主").slice(0,12),score:0}],started:false,i:0,questions:[],locked:false};rooms.set(c,r);s.join(c);cb({ok:true,room:pub(r)});});
s.on("join-room",(d,cb)=>{const r=rooms.get((d.code||"").toUpperCase());if(!r)return cb({ok:false,error:"房間代碼不存在"});if(r.started)return cb({ok:false,error:"遊戲已開始"});if(r.players.length>=50)return cb({ok:false,error:"房間已滿"});r.players.push({id:s.id,name:(d.name||"玩家").slice(0,12),score:0});s.join(r.code);update(r);cb({ok:true,room:pub(r)});});
s.on("start-game",()=>{const r=[...rooms.values()].find(x=>x.host===s.id);if(!r||r.started||r.players.length<2)return;r.started=true;r.i=0;r.questions=[...bank].sort(()=>Math.random()-.5).slice(0,Math.min(10,bank.length));r.locked=false;update(r);next(r);});
s.on("answer",d=>{const r=[...rooms.values()].find(x=>x.players.some(p=>p.id===s.id));if(!r||!r.started||r.locked)return;const q=r.questions[r.i];if(Number(d.answer)!==q.answer){s.emit("feedback",{correct:false});return;}r.locked=true;const p=r.players.find(x=>x.id===s.id);p.score+=100;io.to(r.code).emit("round-result",{winner:p.name,answer:q.answer});update(r);setTimeout(()=>{r.i++;r.locked=false;next(r);},1400);});
s.on("disconnect",()=>{for(const [c,r] of rooms){r.players=r.players.filter(p=>p.id!==s.id);if(!r.players.length){rooms.delete(c);continue;}if(r.host===s.id)r.host=r.players[0].id;update(r);}});
});
server.listen(process.env.PORT||3000,"0.0.0.0",()=>console.log("C 關鍵字知否 V2 啟動"));
