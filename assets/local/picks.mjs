// Guest selections are isolated in memory. Account changes invalidate every pending response.
export function picks(owner,changed,fetcher=fetch){
  const ids=new Set();
  let epoch=0,subject=null,busy=false,problem='';
  function reset(){
    ++epoch;subject=owner();busy=false;problem='';ids.clear();
  }
  async function sync(change){
    if(owner()!==subject){reset();change=null}
    if(!subject||busy)return;
    const token=++epoch;
    busy=true;problem='';changed();
    try{
      const headers={'x-spinfamily-account':subject};
      if(change)headers['content-type']='application/json';
      const res=await fetcher('/api/account/event-favorites',{method:change?'POST':'GET',headers,credentials:'same-origin',cache:'no-store',
        body:change?JSON.stringify(change):undefined,signal:AbortSignal.timeout(12000)});
      if(!res.ok){
        if([401,409].includes(res.status)&&token===epoch)ids.clear();
        throw Error(String(res.status));
      }
      const result=await res.json();
      if(token!==epoch||subject!==owner())return;
      if(!Array.isArray(result.ids)||!result.ids.every(id=>typeof id==='string'))throw Error('format');
      ids.clear();for(const id of result.ids)ids.add(id);
    }catch(e){
      if(token===epoch)problem=e.message==='410'?'That listing has changed. Check the organizer’s page.':'Could not confirm your picks. Retry sync before making another change.';
    }finally{
      if(token===epoch){busy=false;changed()}
    }
  }
  return {ids,reset,sync,get subject(){return subject},get busy(){return busy},get problem(){return problem},
    async toggle(id){
      if(busy||problem)return;
      if(subject!==owner()){reset();changed();return sync()}
      if(subject)return sync({id,save:!ids.has(id)});
      if(ids.has(id))ids.delete(id);else ids.add(id);
      changed();
    }};
}
