import { UserLogin } from "@rk/shared-types";

export interface AuthServiceClient {
    findOne(data: { id: string }): any;
    setup_mfa(email: string): any;
    verify_mfa(data: { token: string, asciiSecret: string }): any
    login(data: UserLogin): any;
}