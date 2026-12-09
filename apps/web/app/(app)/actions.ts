"use server";

import { signOut } from "@/lib/auth";

/** Encerra a sessão do usuário e volta para a página de login. */
export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
