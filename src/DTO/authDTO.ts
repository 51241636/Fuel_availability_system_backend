export interface AuthDTO {
  username: string;
  password: string;
  role?: string;
}

export interface CreateAdminDTO {
  firstName: string;
  userName: string;
  email: string;
  password: string;
  contact?: string;
  address?: string;
}
