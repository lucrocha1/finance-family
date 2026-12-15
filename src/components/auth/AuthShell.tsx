import type { ReactNode } from "react";
import { FlowWordmark } from "@/components/brand/FlowLogo";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

// Splash de autenticação do Flow: fundo escuro com o mesmo brilho branco difuso do
// app + card de vidro com borda animada. Usado por Login e Register.
export const AuthShell = ({ title, subtitle, children }: AuthShellProps) => {
  return (
    <div className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden bg-background px-4 py-8">
      {/* Fundo: brilho branco difuso no centro, como o do app */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "radial-gradient(ellipse 45% 55% at 50% 40%, rgba(255, 255, 255, 0.045), transparent 70%)" }}
      />
      {/* Textura sutil */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-soft-light"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "200px 200px",
        }}
      />

      <div className="relative z-10 w-full max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="relative">
          {/* Borda animada (feixe girando) */}
          <div className="absolute -inset-[1.5px] overflow-hidden rounded-[26px] opacity-70">
            <div className="absolute left-1/2 top-1/2 h-[220%] w-[220%] -translate-x-1/2 -translate-y-1/2 animate-[spin_7s_linear_infinite] bg-[conic-gradient(from_0deg,transparent,rgba(255,255,255,0.35),transparent_28%)]" />
          </div>

          {/* Card glass */}
          <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-black/50 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.04]"
              style={{
                backgroundImage:
                  "linear-gradient(135deg, white 0.5px, transparent 0.5px), linear-gradient(45deg, white 0.5px, transparent 0.5px)",
                backgroundSize: "30px 30px",
              }}
            />

            <div className="mb-6 space-y-1.5 text-center">
              <FlowWordmark className="mx-auto mb-5 h-8 w-auto text-foreground" />
              <h1 className="text-2xl font-medium text-foreground">{title}</h1>
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            </div>

            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
