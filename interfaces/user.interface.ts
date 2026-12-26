export interface User {
  id: number;
  name: string;
  ln_pat: string;
  ln_mat: string;
  phone?: string | null;
  email: string;
  roles: Role[];
  tp_access?: string | null;
  profile_image?: string | null;
}

export interface Role {
  id: number;
  name: string;
  permissions: string[];
}
export interface UserFormProps {
  user?: User;
  onSave: (user: Partial<Omit<User, "id">>) => void;
  onCancel: () => void;
  isLoading: boolean;
}

export type UserPayload = User;
