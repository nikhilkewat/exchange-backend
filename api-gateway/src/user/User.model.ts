import { User, IUser } from './User';
import * as bcrypt from 'bcrypt';
import { Socket } from 'socket.io';

const saltRounds = 10;

export interface WalletDetails {
    margin: number;
}

export interface UserDetails extends Omit<IUser, 'orders' | 'holdings' | 'name' | 'wallet'> {
    orders: [];
    holdings: [];
    wallet: WalletDetails;
}

export interface UserStoreItem {
    user: User;
    username?: string;
    socket?: Socket;
}

export interface UserStoreItemDetails extends UserDetails {
    username: string|undefined;
}

export interface UserStoreItemSensitive extends UserStoreItem {
    password: string;
}
export class UserStore {
    public static users: Map<string, UserStoreItemSensitive> = new Map<string, UserStoreItemSensitive>();

    public static async addUser(
        id:number,
        username: string,
        password: string,
        balance: number,
        holdings: [],
    ): Promise<UserStoreItem> {
        if (this.users.get(username)) {
            return this.findUserByUsername(username);
        }
        const userStoreItem: UserStoreItemSensitive = {
            user: new User(id,username, balance, holdings),
            password: await bcrypt.hash(password, saltRounds),
            username: username,
        };
        this.users.set(username, userStoreItem);

        return this.findUserByUsername(username);
    }

    public static findUserByUsername(username: string): UserStoreItem {
        const user = this.users.get(username);
        if (user) {
            return {
                user: user.user,
                username: user.username,
                socket: user.socket,
            };
        }
        return user!;
    }

    public static findUserByID(id: number): UserStoreItem {
        let user:any=undefined;
        this.users.forEach(element => {
            if (element.user.id === id) {
                user = element;
            }
        });

        // const user = this.users.get(id);
        if (user) {
            return {
                user: user.user,
                username: user.username,
                socket: user.socket,
            };
        }
        return user;
    }


    public static async findUserByUsernameAndAuthenticate(username: string, password: string): Promise<UserStoreItem> {
        const user = this.users.get(username);
        if (!user) {
            throw new Error('User not found');
        } else if (await bcrypt.compare(password, user.password)) {
            return this.findUserByUsername(username);
        } else {
            throw new Error('Wrong password');
        }
    }

    public static async getUserDetails(user: any): Promise<UserDetails> {
        return {
            id: user?.user?.id,
            wallet: { margin: 0 },
            orders: [],
            holdings: [],
        };
    }

    public static async getUserStoreItemDetails(user: UserStoreItem): Promise<UserStoreItemDetails> {
        return {
            ...await this.getUserDetails(user.user),
            username: user.username,
        };
    }

    public static setSocketForUser(username: string, socket: Socket) {
        const user = this.users.get(username);
        if (user) {
            user.socket = socket;
            return {status:true}
        } else {
            return {status:false,message:'User not found'};
            //throw new Error('User not found');
        }
    }

    public static getAllConnectedUsers(){
        return this.users;
    }
}
