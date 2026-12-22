export default {
 async fetch(request, env) {
  const url = new URL(request.url), path = url.pathname;
  const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
  const makeSlots = (start, end) => { const out=[]; for(let t=start;t<=end-60;t+=30) out.push(String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')); return out; };
  const slotsFor = date => { const day=new Date(date+'T12:00:00').getUTCDay(); return day===0 ? makeSlots(480,720) : [...makeSlots(480,720),...makeSlots(810,1140)]; };
  if(path==='/api/health') return json({ok:true});
  if(path==='/api/slots' && request.method==='GET'){
   const date=url.searchParams.get('date'); if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')) return json({error:'Data inválida'},400);
   const rows=await env.DB.prepare('SELECT time FROM bookings WHERE date=? AND status != ?').bind(date,'cancelado').all();
   const booked=(rows.results||[]).map(x=>x.time);
   const blocked=slotsFor(date).filter(candidate=>booked.some(existing=>Math.abs((+existing.slice(0,2)*60+ +existing.slice(3))- (+candidate.slice(0,2)*60+ +candidate.slice(3)))<60));
   return json({blocked});
  }
  if(path==='/api/bookings' && request.method==='POST'){
   let b; try{b=await request.json()}catch{return json({error:'JSON inválido'},400)}
   if(!b.name||!b.phone||!b.service||!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')||!/^\d{2}:\d{2}$/.test(b.time||'')) return json({error:'Preencha todos os campos'},400);
   const dt=new Date(b.date+'T12:00:00'); if(Number.isNaN(dt.getTime())||dt.toISOString().slice(0,10)!==b.date) return json({error:'Data inválida'},400);
   if(!slotsFor(b.date).includes(b.time)) return json({error:'Horário não permitido'},400);
   const now=new Date(); const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10); if(b.date<today) return json({error:'Não é possível agendar no passado'},400);
   try{
    const result=await env.DB.prepare('INSERT INTO bookings (name,phone,service,price,date,time,status,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(String(b.name).slice(0,100),String(b.phone).slice(0,30),String(b.service).slice(0,100),Number(b.price)||0,b.date,b.time,'agendado',new Date().toISOString()).run();
    return json({ok:true,id:result.meta.last_row_id},201);
   } catch(e){ if(String(e).toLowerCase().includes('unique')||String(e).toLowerCase().includes('horário ocupado')||String(e).toLowerCase().includes('overlap')) return json({error:'Esse horário ou um horário próximo já está reservado.'},409); return json({error:'Erro ao salvar agendamento'},500); }
  }
  if(path.startsWith('/api/admin/')){
   const key=request.headers.get('x-admin-key'); if(!env.ADMIN_KEY||key!==env.ADMIN_KEY) return json({error:'Acesso não autorizado'},401);
   if(path==='/api/admin/bookings' && request.method==='GET'){
    const date=url.searchParams.get('date'); const res=await env.DB.prepare('SELECT id,name,phone,service,price,date,time,status,created_at FROM bookings ORDER BY date,time').all(); let rows=res.results||[]; if(date) rows=rows.filter(x=>x.date===date); return json({bookings:rows});
   }
   const m=path.match(/^\/api\/admin\/bookings\/(\d+)$/); if(m&&request.method==='PATCH'){
    let b; try{b=await request.json()}catch{return json({error:'JSON inválido'},400)}
    if(!['agendado','concluido','cancelado'].includes(b.status)) return json({error:'Status inválido'},400);
    await env.DB.prepare('UPDATE bookings SET status=? WHERE id=?').bind(b.status,Number(m[1])).run(); return json({ok:true});
   }
  }
  return env.ASSETS.fetch(request);
 }
};
