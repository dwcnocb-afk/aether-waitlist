module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed.' }); }
  const origin=req.headers.origin, host=req.headers.host;
  if(origin&&host&&new URL(origin).host!==host) return res.status(403).json({error:'Request origin not allowed.'});
  const body=req.body&&typeof req.body==='object'?req.body:{};
  if(body.website) return res.status(200).json({ok:true});
  const clean=(v,n)=>typeof v==='string'?v.trim().replace(/[<>]/g,'').slice(0,n):'';
  const name=clean(body.name,100), email=clean(body.email,254).toLowerCase(), brokerage=clean(body.brokerage,120);
  const teamSize=clean(body.teamSize,40), currentCRM=clean(body.currentCRM,120), responseSpeed=clean(body.responseSpeed,40), licensedStates=clean(body.licensedStates,250);
  const allowed=['Website','Google Ads','Facebook / Instagram Ads','Zillow','LendingTree','Bankrate / NerdWallet','Referral','Realtor / Partner','Other'];
  const leadSources=Array.isArray(body.leadSources)?[...new Set(body.leadSources.filter(v=>allowed.includes(v)))]:[];
  if(!name||!brokerage||!teamSize||!currentCRM===''||!responseSpeed||!licensedStates||!leadSources.length||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||body.consent!==true)
    return res.status(400).json({error:'Complete all qualification fields and provide a valid email and consent.'});
  let score=0; const reasons=[];
  if(teamSize==='Solo'||teamSize==='2–5 people'){score+=2;reasons.push('small independent team (+2)');} else if(teamSize==='6–10 people'){score+=1;reasons.push('mid-sized team (+1)');}
  if(/^(none|no|manual)$/i.test(currentCRM)){score+=2;reasons.push('no dedicated CRM (+2)');} else if(/spreadsheet|excel|google sheets/i.test(currentCRM)){score+=1;reasons.push('spreadsheet-led workflow (+1)');}
  if(leadSources.some(s=>['Google Ads','Facebook / Instagram Ads','Zillow','LendingTree','Bankrate / NerdWallet'].includes(s))){score+=2;reasons.push('paid/third-party lead channels (+2)');} else if(leadSources.length>=2){score+=1;reasons.push('multiple lead channels (+1)');}
  if(['1–4 hours','Same day','Next day or later'].includes(responseSpeed)){score+=2;reasons.push('response-time opportunity (+2)');} else if(responseSpeed==='15–60 minutes'){score+=1;reasons.push('moderate response-time opportunity (+1)');}
  if(licensedStates){score+=1;reasons.push('licensing footprint supplied (+1)');}
  const leadScore=score>=6?'Hot':score>=3?'Warm':'Cold';
  const {AIRTABLE_TOKEN,AIRTABLE_WAITLIST_BASE_ID,AIRTABLE_WAITLIST_TABLE_ID}=process.env;
  if(!AIRTABLE_TOKEN||!AIRTABLE_WAITLIST_BASE_ID||!AIRTABLE_WAITLIST_TABLE_ID) return res.status(503).json({error:'The waitlist is not connected yet.'});
  const endpoint=`https://api.airtable.com/v0/${encodeURIComponent(AIRTABLE_WAITLIST_BASE_ID)}/${encodeURIComponent(AIRTABLE_WAITLIST_TABLE_ID)}`;
  try {
    const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${AIRTABLE_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({records:[{fields:{
      Name:name,Email:email,Brokerage:brokerage,'Team size':teamSize,'Lead sources':leadSources,'Current CRM':currentCRM,'Response speed':responseSpeed,'Licensed states':licensedStates,'Lead score':leadScore,'Score points':score,'Score rationale':reasons.join('; '),Status:'Waitlisted',Joined:new Date().toISOString(),Consent:true,Source:'Aether AI landing page'
    }}]})});
    if(!response.ok){console.error('Airtable waitlist write failed:',response.status,(await response.text()).slice(0,500));return res.status(502).json({error:'We could not save your details right now. Please try again.'});}
    return res.status(201).json({ok:true,leadScore});
  } catch(error){console.error('Waitlist storage request failed.');return res.status(502).json({error:'We could not save your details right now. Please try again.'});}
};