module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed.' }); }
  const origin=req.headers.origin, host=req.headers.host;
  if(origin&&host&&new URL(origin).host!==host) return res.status(403).json({error:'Request origin not allowed.'});
  const body=req.body&&typeof req.body==='object'?req.body:{};
  if(body.website) return res.status(200).json({ok:true});
  const clean=(v,n)=>typeof v==='string'?v.trim().replace(/[<>]/g,'').slice(0,n):'';
  const name=clean(body.name,100), email=clean(body.email,254).toLowerCase(), brokerage=clean(body.brokerage,120);
  const teamSize=clean(body.teamSize,40), brokerageType=clean(body.brokerageType,60), primaryMarket=clean(body.primaryMarket,40), currentCRM=clean(body.currentCRM,120), responseSpeed=clean(body.responseSpeed,40), licensedStates=clean(body.licensedStates,250);
  const allowed=['Website','Google Ads','Facebook / Instagram Ads','Zillow','LendingTree','Bankrate / NerdWallet','Referral','Realtor / Partner','Other'];
  const leadSources=Array.isArray(body.leadSources)?[...new Set(body.leadSources.filter(v=>allowed.includes(v)))]:[];
  if(!name||!brokerage||!teamSize||!brokerageType||!primaryMarket||!currentCRM||!responseSpeed||!licensedStates||!leadSources.length||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||body.consent!==true)
    return res.status(400).json({error:'Complete all qualification fields and provide a valid email and consent.'});
  let score=0; const reasons=[];
  // Align with Aether AI Sales Agent ICP: independent mortgage brokers, 1–5 staff, Houston/Texas.
  if(brokerageType==='Independent mortgage brokerage'){score+=2;reasons.push('independent brokerage ICP (+2)');}
  if(teamSize==='Solo'||teamSize==='2–5 people'){score+=2;reasons.push('1–5 person team ICP (+2)');} else if(teamSize==='6–10 people'){score+=1;reasons.push('small-team adjacent (+1)');}
  if(primaryMarket==='Houston metro'){score+=2;reasons.push('Houston target market (+2)');} else if(primaryMarket==='Elsewhere in Texas'){score+=1;reasons.push('Texas target market (+1)');}
  if(/^(none|no|manual)$/i.test(currentCRM)){score+=1;reasons.push('no dedicated CRM (+1)');} else if(/spreadsheet|excel|google sheets/i.test(currentCRM)){score+=1;reasons.push('spreadsheet-led workflow (+1)');}
  if(['1–4 hours','Same day','Next day or later'].includes(responseSpeed)){score+=1;reasons.push('response-time opportunity (+1)');}
  if(leadSources.some(s=>['Google Ads','Facebook / Instagram Ads','Zillow','LendingTree','Bankrate / NerdWallet'].includes(s))){score+=1;reasons.push('paid/third-party lead channels (+1)');}
  const leadScore=score>=6?'Hot':score>=3?'Warm':'Cold';
  const {AIRTABLE_TOKEN,AIRTABLE_WAITLIST_BASE_ID,AIRTABLE_WAITLIST_TABLE_ID}=process.env;
  if(!AIRTABLE_TOKEN||!AIRTABLE_WAITLIST_BASE_ID||!AIRTABLE_WAITLIST_TABLE_ID) return res.status(503).json({error:'The waitlist is not connected yet.'});
  const endpoint=`https://api.airtable.com/v0/${encodeURIComponent(AIRTABLE_WAITLIST_BASE_ID)}/${encodeURIComponent(AIRTABLE_WAITLIST_TABLE_ID)}`;
  try {
    const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${AIRTABLE_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({records:[{fields:{
      Name:name,Email:email,Brokerage:brokerage,'Brokerage type':brokerageType,'Primary market':primaryMarket,'Team size':teamSize,'Lead sources':leadSources,'Current CRM':currentCRM,'Response speed':responseSpeed,'Licensed states':licensedStates,'Lead score':leadScore,'Score points':score,'Score rationale':reasons.join('; '),Status:'Waitlisted',Joined:new Date().toISOString(),Consent:true,Source:'Aether AI landing page'
    }}]})});
    if(!response.ok){console.error('Airtable waitlist write failed:',response.status,(await response.text()).slice(0,500));return res.status(502).json({error:'We could not save your details right now. Please try again.'});}
    return res.status(201).json({ok:true,leadScore});
  } catch(error){console.error('Waitlist storage request failed.');return res.status(502).json({error:'We could not save your details right now. Please try again.'});}
};