import { Injectable } from '@nestjs/common';
import { MFAResposne } from '@rk/shared-types';
import { firstValueFrom } from 'rxjs';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';

@Injectable()
export class AuthService {
  constructor(private readonly grpcClients: GrpcClientsService) {}

  findUser(id: string) {
    return firstValueFrom(this.grpcClients.getAuthClient().findOne({ id }));
  }

  async setup_mfa(email: string) {
    const d: MFAResposne = await firstValueFrom(
      this.grpcClients.getAuthClient().setup_mfa(email),
    );
    await firstValueFrom(
      this.grpcClients
        .getUserClient()
        .update_mfa_status({ email, mfaSecret: d?.asciiSecret }),
    );
    return d;
  }

  verify_mfa(data: { token: string; asciiSecret: string }) {
    return firstValueFrom(this.grpcClients.getAuthClient().verify_mfa(data));
  }
}
