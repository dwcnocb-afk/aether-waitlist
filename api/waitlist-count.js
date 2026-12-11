module.exports = async function handler(req,res){
  res.setHeader('Cache-Control','no-store, no-cache, must-revalidate');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed.'});}
  const {AIRTABLE_TOKEN,AIRTABLE_WAITLIST_BASE_ID,AIRTABLE_WAITLIST_TABLE_ID}=process.env;
  if(!AIRTABLE_TOKEN||!AIRTABLE_WAITLIST_BASE_ID||!AIRTABLE_WAITLIST_TABLE_ID)return res.status(503).json({error:'Waitlist count unavailable.'});
  try{
    let offset,registered=0;
    do{
      const url=new URL(`https://api.airtable.com/v0/${encodeURIComponent(AIRTABLE_WAITLIST_BASE_ID)}/${encodeURIComponent(AIRTABLE_WAITLIST_TABLE_ID)}`);
      url.searchParams.set('pageSize','100');url.searchParams.append('fields[]','Status');if(offset)url.searchParams.set('offset',offset);
      const response=await fetch(url,{headers:{Authorization:`Bearer ${AIRTABLE_TOKEN}`}});
      if(!response.ok)throw new Error('Airtable count request failed: '+response.status);
      const data=await response.json();
      registered+=(data.records||[]).filter(r=>!['withdrawn','cancelled','canceled'].includes(String(r.fields?.Status||'').trim().toLowerCase())).length;
      offset=data.offset;
    }while(offset);
    return res.status(200).json({registered,capacity:15,remaining:Math.max(0,15-registered)});
  }catch(error){console.error('Waitlist count request failed:',error.message);return res.status(502).json({error:'Waitlist count unavailable.'});}
};