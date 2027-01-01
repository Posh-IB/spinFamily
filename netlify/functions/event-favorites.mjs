import {accountUser} from '../../server/device-session.mjs';
import {transaction} from '../../server/database.mjs';
import {favorites} from '../../server/event-favorites.mjs';
export default req=>favorites(req,{getUser:()=>accountUser(req),transaction});
export const config={path:'/api/account/event-favorites',method:['GET','POST']};
