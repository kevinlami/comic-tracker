import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Configuração única de autenticação (Auth.js v5).
 *
 * Sessão JWT (stateless): a API NestJS valida o mesmo token com o
 * `AUTH_SECRET` compartilhado — por isso a secret deve ser idêntica
 * nos dois apps.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
});
