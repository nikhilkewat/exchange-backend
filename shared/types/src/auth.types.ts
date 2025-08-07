export interface AuthResponse {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

export interface RegisterUserDto {
  id?: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  role?: "USER" | "ADMIN";
  provider?: string;
  providerId?: string;
  referralCode?: string;
  acceptedTerms?: boolean;
  phone?: string;
  countryId?: number;
  dateOfBirth?: string;
}

export interface LoginUserDto {
  email: string;
  password: string;
}

export type MFAResposne = {
  qrCodeUrl: string;
  asciiSecret: string;
};
