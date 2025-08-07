import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateCoinsPairs {
  @IsUUID()
  @IsNotEmpty()
  primaryCoinId: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  secondaryCoinIds: string[];
}

export class CreateCoinPayload {
  @IsString()
  name?: string;

  @IsString()
  nameId?: string;

  @IsString()
  symbol: string;

  @IsString()
  priceUsd?: string;

  @IsString()
  coinId?: bigint | string;

  @IsString()
  contractAddress?: string;

  @IsString()
  descriptionId?: string;

  @IsString()
  imageUrl?: string;

  @IsString()
  blockchainSites?: string;

  @IsString()
  platformDecimals?: string;

  @IsString()
  chain?: string;

  @IsString()
  depositFee?: number;

  @IsString()
  withdrawFee?: number;

  @IsString()
  minDepositAmount?: number;

  @IsString()
  minWithdrawAmount?: number;

  @IsString()
  precision?: number;

  @IsString()
  blockchainKey?: string;
}

export class CoinsList {
  @IsNotEmpty()
  @IsNumber()
  start: number;

  @IsNotEmpty()
  @IsNumber()
  limit: number;

  @IsNotEmpty()
  @IsString()
  type?: string;
}
