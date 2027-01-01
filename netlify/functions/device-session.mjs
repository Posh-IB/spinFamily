import {deviceSession} from '../../server/device-session.mjs';
export default async function handler(req){return deviceSession(req);}
export const config={path:'/api/account/device',method:'POST'};
