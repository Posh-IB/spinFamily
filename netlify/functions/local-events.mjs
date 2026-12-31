import {currentFeed} from '../../server/local-events.mjs';
export default async function handler(req){
  if(req.method!=='GET')return new Response(null,{status:405});
  const feed=await currentFeed();
  return Response.json(feed,{headers:{
    'Cache-Control':'public, max-age=300',
    'Netlify-CDN-Cache-Control':'public, durable, s-maxage=1800, stale-while-revalidate=300'
  }});
}
export const config={path:'/api/local/events',method:'GET'};
