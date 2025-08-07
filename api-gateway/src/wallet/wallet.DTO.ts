import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import {
  OperationType,
  WalletKind,
} from 'llt-migrations/prisma/generated/prisma';

export class CreateUserWallet {
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @IsString()
  currency: string;

  @IsPositive()
  @IsNumber()
  amount: number;

  @IsEnum(WalletKind)
  kind: WalletKind;
}

export class Transaction {
  @IsUUID()
  @IsString()
  walletAddress: string;

  @IsNumber()
  @IsNotEmpty()
  @IsPositive()
  amount: number;

  @IsUUID()
  @IsString()
  beneficiaryId: string;

  @IsEnum(OperationType)
  operation: OperationType;
}

export class CreateWalletDTO {
  @ApiProperty()
  userId: string;
}

export class WalletDepositAddress {
  @ApiProperty()
  vaultId: string;
  @ApiProperty()
  asset: string;
}
