/**
 * Usuário autenticado presente no `Request` após a validação do token
 * JWT pelo `AuthGuard`. O `id` é o uuid do registro no banco — o dono
 * de todos os dados do usuário.
 */
export interface RequestUser {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: RequestUser;
    }
  }
}
