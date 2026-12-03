const fs = require('fs');
const assert = require('assert/strict');
const stamp = Date.now(), password = 'QaOsce2026!';
const target = Number(process.argv[2] || 1);
assert.ok(Number.isInteger(target) && target >= 1 && target <= 10);
async function req(path, token, method='GET', body) {
  const r = await fetch('http://127.0.0.1:4000/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json();assert.ok(r.ok,JSON.stringify(data));return data;
}
(async()=>{
  const admin=await req('/auth/login',null,'POST',{email:'admin@osce.id',password:'OsceFarma123!'});
  const users=[];
  for(let i=0;i<2;i++){
    const body={nama:`QA Godot ${stamp} ${i}`,email:`qa-godot-${stamp}-${i}@osce.id`,password,role:i?'PENGAWAS':'PESERTA',isActive:true,...(i?{kodePengawas:`PGW-${600+stamp%300}`}:{nomorPeserta:`OSCE-2097-${String(stamp%10000).padStart(4,'0')}`})};
    users.push((await req('/admin/users',admin.token,'POST',body)).user);
  }
  const {exam}=await req('/admin/exams',admin.token,'POST',{nama:`QA Godot ${stamp}`,tanggal:'2026-12-03',jumlahStation:10,durasiStationDetik:600,autoPopulateStations:true});
  await req(`/admin/exams/${exam.id}/status`,admin.token,'PATCH',{status:'SIAP'});
  const {session}=await req('/admin/sessions',admin.token,'POST',{examId:exam.id,namaSesi:`QA Godot ${stamp}`,waktuMulai:new Date(Date.now()+3600000).toISOString(),waktuSelesai:new Date(Date.now()+14400000).toISOString(),durasiRotasiDetik:600,kapasitasMaksimal:500});
  await req(`/admin/sessions/${session.id}/participants`,admin.token,'POST',{userIds:[users[0].id]});
  await req(`/admin/sessions/${session.id}/supervisors`,admin.token,'POST',{userIds:[users[1].id]});
  await req(`/admin/sessions/${session.id}/start`,admin.token,'POST');
  const participant=await req('/auth/login',null,'POST',{email:users[0].email,password});
  let active=await req('/participant/sessions/active',participant.token);
  const {PrismaClient}=require('@prisma/client');
  const creds=JSON.parse(fs.readFileSync('.local/database.json'));
  const db=new PrismaClient({datasources:{db:{url:`postgresql://osce:${creds.password}@127.0.0.1:55432/osce_local`}}});
  try {
    while(active.activeAttempt.urutanRotasi < target){
      const id=active.activeAttempt.id;
      const owned=await db.stationAttempt.findUnique({where:{id},include:{examParticipant:{include:{session:true}}}});
      assert.equal(owned.examParticipant.sessionId,session.id);
      assert.ok(owned.examParticipant.session.nama.startsWith('QA Godot '));
      await db.stationAttempt.update({where:{id},data:{mulaiAt:new Date(Date.now()-601000)}});
      for(let n=0;n<50;n++){
        await new Promise(r=>setTimeout(r,200));
        active=await req('/participant/sessions/active',participant.token);
        if(active.activeAttempt?.id!==id && active.activeAttempt?.rawStatus==='BERJALAN')break;
      }
      assert.notEqual(active.activeAttempt?.id,id,'Scheduler rotation timeout');
      assert.equal(active.activeAttempt?.rawStatus,'BERJALAN','Next attempt must be started by scheduler');
    }
  } finally { await db.$disconnect(); }
  fs.writeFileSync('.qa/godot-fixture.json',JSON.stringify({email:users[0].email,password,attemptId:active.activeAttempt.id,sessionId:session.id,station:target}));
  console.log('Created dedicated QA Godot session at station',target);
})().catch(e=>{console.error(e);process.exitCode=1});
