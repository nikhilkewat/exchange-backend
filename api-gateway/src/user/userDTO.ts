import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  MinLength,
  IsBoolean,
  IsOptional,
  IsNotEmpty,
  IsUUID,
  IsEnum,
  IsNumber,
} from 'class-validator';

export class UserDTO {
  @ApiProperty({ format: 'email' })
  email: string;

  @ApiProperty()
  password: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;
}

export class UploadKYCDocParams {
  @IsString()
  selfiePicture?: string;

  @IsString()
  idProofBack?: string;

  @IsString()
  idProofFront?: string;

  @IsString()
  firstName?: string;

  @IsString()
  lastName?: string;

  @IsString()
  country?: string;

  @IsString()
  phone?: string;

  @IsString()
  address?: string;

  @IsBoolean()
  acceptedTerms?: boolean;

  @IsString()
  pinCode?: string;

  @IsString()
  city?: string;

  @IsString()
  docType?: string;

  @IsString()
  dateOfBirth?: string;

  @IsString()
  docSubmissionDate?: Date;
}

export class ApproveKyc {
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @IsString()
  status?: string;

  @IsString()
  reason?: string;
}

export class UserLoginDTO {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty()
  @IsString({ message: 'password should be string' })
  @IsNotEmpty()
  password: string;
}

enum Roles {
  USER = 'USER',
  ADMIN = 'ADMIN',
}

export class UserId {
  @IsUUID()
  @IsString()
  userId: string;
}

export class RegisterUserDto {
  @ApiPropertyOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @MinLength(6)
  password: string;

  @ApiProperty()
  @IsString()
  firstName?: string;

  @ApiProperty()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional()
  referralCode?: string;

  @IsBoolean()
  @ApiProperty({ default: false })
  acceptedTerms: boolean;

  @IsEnum(Roles)
  @ApiProperty({ default: 'USER' })
  role?: Roles;

  @ApiPropertyOptional({ default: null })
  @IsString()
  provider?: string;

  @ApiPropertyOptional({ default: null })
  @IsString()
  providerId?: string;

  @ApiPropertyOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsNumber()
  countryId?: number;

  @ApiPropertyOptional()
  @IsString()
  dateOfBirth?: string;
}

export class UserList {
  @IsNotEmpty()
  @IsNumber()
  page?: number;

  @IsNotEmpty()
  @IsNumber()
  limit?: number;

  @IsNotEmpty()
  @IsString()
  term?: string;
}
