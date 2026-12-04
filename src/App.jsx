import { useEffect } from 'react';
import { state, useVersion } from './store';
import { VIEWS } from './views';
import { Header, OfflineBanner, Sidebar, SuppBanner, ModalHost, UcModal, SealModal, Toast } from './components/Layout';

export default function App() {
  useVersion(); // se re-rend à chaque refresh()
  useEffect(() => { document.body.classList.toggle('tablet-mode', state.tablet); });
  const View = VIEWS[state.view] || VIEWS.dashboard;
  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Header />
      <OfflineBanner />
      <div className="flex-1 flex relative">
        <Sidebar />
        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
          <div className="space-y-4">
            <SuppBanner />
            <View />
          </div>
        </main>
      </div>
      <ModalHost />
      <UcModal />
      <SealModal />
      <Toast />
    </div>
  );
}
