import TabNav from "@/components/TabNav";
import { GameStateProvider } from "@/components/GameStateProvider";
import EquipoHeader, { EquipoAcciones } from "@/components/EquipoHeader";
import LigaGate from "@/components/LigaGate";
import LegalGate from "@/components/legal/LegalGate";
import ActividadTracker from "@/components/ActividadTracker";
import { ChatProvider } from "@/components/ChatProvider";
import EnlacesLegales from "@/components/legal/EnlacesLegales";
import BotonMinijuegos from "@/components/BotonMinijuegos";
import ResumenSemanal from "@/components/ResumenSemanal";
import AvisoPushInicial from "@/components/AvisoPushInicial";
import { MundialProvider } from "@/components/MundialProvider";
import { ReyesProvider } from "@/components/ReyesProvider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LegalGate>
    <GameStateProvider>
      <ActividadTracker />
      <LigaGate>
      <ChatProvider>
      <MundialProvider>
      <ReyesProvider>
        <header className="banner-tablero">
          <div className="mx-auto max-w-5xl px-4 pb-5 pt-[calc(env(safe-area-inset-top)+1rem)]">
            <EquipoHeader />
          </div>
        </header>

        <div className="mx-auto max-w-5xl px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:pb-16">
          <EquipoAcciones />

          <TabNav />
          <BotonMinijuegos />
          <ResumenSemanal />
          <AvisoPushInicial />

          <main className="mt-6">{children}</main>

          <EnlacesLegales className="mt-10" />
        </div>
      </ReyesProvider>
      </MundialProvider>
      </ChatProvider>
      </LigaGate>
    </GameStateProvider>
    </LegalGate>
  );
}
