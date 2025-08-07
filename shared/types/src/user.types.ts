export type UserLogin = {
  id?: string;
  email: string;
  password?: string;
};

export type UserResponse = {
  id?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  roles?: string[];
  password?: string;
};

export type User = {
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
};

export type UserIdInfo = {
  userId: string;
};

export type UsersCreds = {
  users: [
    {
      email: string;
      password: string;
    }
  ];
};
