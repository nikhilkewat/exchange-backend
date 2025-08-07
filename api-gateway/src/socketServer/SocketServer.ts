import { Server } from 'http';
import { Socket, Server as SocketIOServer } from 'socket.io';
import * as sharedSession from 'express-socket.io-session';
import { session } from '../socketServer/SocketApp';
import { UserStore } from '../user/User.model';

export class SocketServer {
  private socket: SocketIOServer;

  constructor(server: Server, onNewConnection?: (socket: Socket) => void) {
    this.socket = new SocketIOServer(server, {
      cors: {
        origin: '*',
        methods: ['*'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        exposedHeaders: [
          'Content-Length',
          'Content-Range',
          'Content-Disposition',
          'Content-Encoding',
          'Content-Language',
          'Expires',
          'Cache-Control',
          'Pragma',
          'Last-Modified',
          'ETag',
          'Connection',
          'Set-Cookie',
        ],
      },
      maxHttpBufferSize: 1e8, // 100 MB we can upload to server (By Default = 1 MB)
      pingTimeout: 60000, // increase ping timeout
    });
    this.socket.use(sharedSession(session, { autoSave: true }));
    this.socket.on('connection', (socket: Socket) => {
      //@ts-ignore
      socket.auth = false;
      socket.emit('connected', socket.id);
      socket.on('authenticate', async (auth) => {
        console.log('authenticate auth : ', auth);
        // const { userid,email } = JSON.parse(auth);
        if (auth !== null) {
          const { userid, firstname } = auth;
          // Find user
          let user = UserStore.findUserByUsername(firstname);
          if (user === null || user === undefined) {
            user = await UserStore.addUser(userid, firstname, '', 0, []);
            if (user === null || user === undefined) {
              socket.emit('error', { message: 'No user found' });
            } else {
              //@ts-ignore
              socket.auth = true;
              // @ts-ignore
              socket.user = user;
              UserStore.setSocketForUser(userid, socket);
            }
          } else {
            //@ts-ignore
            socket.auth = true;
            // @ts-ignore
            socket.user = user;
            UserStore.setSocketForUser(userid, socket);
          }
        }
      });
      if (onNewConnection) onNewConnection(socket);
    });
  }

  send(socket: Socket, type: string, data: unknown): void {
    socket.emit(type, data);
  }

  broadcast(type: string, data: unknown): void {
    console.log("broadcast",UserStore.getAllConnectedUsers().values())
    this.socket.emit(type, data);
  }
}
