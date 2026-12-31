import {getUser} from '@netlify/identity';
import {transaction} from '../../server/database.mjs';
import {favorites} from '../../server/event-favorites.mjs';
export default req=>favorites(req,{getUser,transaction});
export const config={path:'/api/account/event-favorites',method:['GET','POST']};
