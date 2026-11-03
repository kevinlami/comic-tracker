import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MainNav } from "@/components/main-nav";
import { ShutdownButton } from "@/components/shutdown-button";
import { signOutAction } from "./actions";

/**
 * Layout das rotas autenticadas (acervo, quadrinhos e sites).
 * A sessão é reavaliada a cada request; a fronteira real de segurança
 * é a API, que rejeita qualquer acesso sem token JWT válido.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await auth();
  if (!session) {
    redirect("/login");
  }

  const user = session.user;

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-surface/85 backdrop-blur-md border-b border-outline-variant">
        <div className="max-w-6xl mx-auto h-full px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 group rounded focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
            >
              <span className="text-2xl leading-none select-none" aria-hidden="true">
                📚
              </span>
              <span className="text-headline-sm sm:text-headline-lg text-on-surface tracking-tight group-hover:text-primary transition-colors">
                Comic Tracker
              </span>
            </Link>
            <MainNav />
          </div>

          <div className="flex items-center gap-3 sm:gap-6">
            {user?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.image}
                alt=""
                className="size-8 rounded-full object-cover"
              />
            ) : null}
            <span className="hidden sm:block text-body-sm text-on-surface-variant max-w-40 truncate">
              {user?.name ?? user?.email ?? ""}
            </span>
            <form action={signOutAction}>
              <button
                type="submit"
                className="text-label-md text-on-surface-variant hover:text-primary transition-colors rounded focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
              >
                Sair
              </button>
            </form>
            <ShutdownButton />
          </div>
        </div>
      </header>

      <main className="w-full pt-16 flex-1">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-4 sm:py-8">
          {children}
        </div>
      </main>

      <footer className="w-full bg-surface-container-lowest border-t border-outline-variant py-6">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-body-sm text-on-surface-variant">
          <span>© 2026 Comic Tracker. Minimalist Graphic Fiction Vault.</span>
          <span className="text-caption text-outline">
            Seus dados ficam no seu acervo
          </span>
        </div>
      </footer>
    </>
  );
}
