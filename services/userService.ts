import { User } from "@/interfaces/user.interface";
import axiosClient from "./axiosClient";

export type UpdateMePayload = Pick<
  User,
  "name" | "ln_pat" | "ln_mat" | "email"
> & {
  phone?: string | null;
};

export const getMe = async () => {
  const { data } = await axiosClient.get<{ data: User }>(`/auth/me`);
  return data;
};

export const updateMe = async (payload: UpdateMePayload) => {
  await axiosClient.put(`/auth/me`, payload);
};
