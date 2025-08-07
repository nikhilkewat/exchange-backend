import * as express from 'express';
import * as compression from 'compression';
import * as expressSession from 'express-session';
// import path from 'path';



// Create Express server
const socketApp = express();
socketApp.use(compression());

const session = expressSession({
    resave: true,
    saveUninitialized: true,
    secret: process.env['SESSION_SECRET'] || '12345678',
});
socketApp.use(session);
// If a user is logged in, fill up req.user with user details


// export default socketApp;
export { socketApp,session };
