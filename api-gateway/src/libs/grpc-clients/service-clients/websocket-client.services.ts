import { NotificationRequest } from "@rk/shared-types"
export interface SocketServiceClient {

    SendNotification(data: NotificationRequest): any
}
