import { WorldProvider } from './lib/world.js';
import { PlansView } from './views/PlansView.js';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  defaultPublicConfig,
  type BootstrapDTO,
  type PublicConfig,
  type UnauthenticatedBootstrapDTO,
} from '@lovesync/shared';
import { apiFetch, setCsrfToken } from './lib/api.js';
import { getDictionary } from './lib/i18n.js';
import { connectSocket, disconnectSocket } from './lib/socket.js';
import { applyThemeToDom, useUiStore } from './lib/store.js';
import { AppNavigation } from './components/AppNavigation.js';
import { ConnectionBanner, HeartBurstOverlay, ToastHost } from './components/Ui.js';
import { Mascot } from './art/Mascot.js';
import { OnboardingView } from './views/OnboardingView.js';
import { HomeView } from './views/HomeView.js';

// Route-level code splitting for faster mobile startup
const ChatView = lazy(() => import('./views/ChatView.js').then((m) => ({ default: m.ChatView })));
const TogetherHubView = lazy(() => import('./views/TogetherHubView.js').then((m) => ({ default: m.TogetherHubView })));
const LiveTouchView = lazy(() => import('./views/LiveTouchView.js').then((m) => ({ default: m.LiveTouchView })));
const DrawingView = lazy(() => import('./views/DrawingView.js').then((m) => ({ default: m.DrawingView })));
const HighFiveView = lazy(() => import('./views/HighFiveView.js').then((m) => ({ default: m.HighFiveView })));
const PuzzleView = lazy(() => import('./views/PuzzleView.js').then((m) => ({ default: m.PuzzleView })));
const DailyQuestionView = lazy(() => import('./views/DailyQuestionView.js').then((m) => ({ default: m.DailyQuestionView })));
const DateIdeasView = lazy(() => import('./views/DateIdeasView.js').then((m) => ({ default: m.DateIdeasView })));
const TimeCapsulesView = lazy(() => import('./views/TimeCapsulesView.js').then((m) => ({ default: m.TimeCapsulesView })));
const OpenWhenView = lazy(() => import('./views/OpenWhenView.js').then((m) => ({ default: m.OpenWhenView })));
const EveningRitualView = lazy(() => import('./views/EveningRitualView.js').then((m) => ({ default: m.EveningRitualView })));
const StarJarView = lazy(() => import('./views/StarJarView.js').then((m) => ({ default: m.StarJarView })));
const MemoriesView = lazy(() => import('./views/MemoriesView.js').then((m) => ({ default: m.MemoriesView })));
const RoomSettingsView = lazy(() => import('./views/RoomSettingsView.js').then((m) => ({ default: m.RoomSettingsView })));

export function App() {
  const qc = useQueryClient();
  const {
    tab,
    togetherView,
    setTab,
    setTogetherView,
    language,
    setLanguage,
    theme,
    setTheme,
    setReducedMotion,
    online,
    setOnline,
    socketConnected,
    setSocketConnected,
    toasts,
    dismissToast,
    heartBurstAt,
    triggerHeartBurst,
    pushToast,
  } = useUiStore();
  const [focusReunion, setFocusReunion] = useState(false);

  const initialInviteCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('code') ?? undefined
      : undefined;

  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: () => apiFetch<PublicConfig>('/api/config'),
    staleTime: Infinity,
  });

  const bootstrapQuery = useQuery({
    queryKey: ['bootstrap'],
    queryFn: async () => {
      const res = await apiFetch<BootstrapDTO | UnauthenticatedBootstrapDTO>('/api/bootstrap');
      setCsrfToken(res.csrfToken);
      return res;
    },
    retry: 1,
  });

  const config = configQuery.data ?? defaultPublicConfig;
  const dict = getDictionary(language);
  const authData = bootstrapQuery.data?.authenticated ? bootstrapQuery.data : null;

  useEffect(() => {
    document.title = `${config.appName} — ${config.tagline}`;
  }, [config.appName, config.tagline]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab, togetherView, authData?.room.id]);

  useEffect(() => {
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mql) return;
    const handler = () => {
      if (useUiStore.getState().theme === 'system') applyThemeToDom('system');
    };
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setOnline]);

  useEffect(() => {
    if (!authData) return;
    setLanguage(authData.me.language);
    setTheme(authData.me.theme);
    setReducedMotion(authData.me.reducedMotion);
  }, [authData?.me.id]);

  useEffect(() => {
    if (!authData) {
      disconnectSocket();
      setSocketConnected(false);
      return;
    }

    const socket = connectSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onHeart = (heart: { senderId: string; note: string | null }) => {
      if (heart.senderId !== authData.me.id) {
        triggerHeartBurst();
        pushToast(heart.note ? `♥ ${heart.note}` : `♥ ${authData.partner?.displayName ?? ''}`, 'success');
      }
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    };
    const onRefreshBootstrap = () => {
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    };
    const onMessageNew = () => {
      qc.invalidateQueries({ queryKey: ['messages-preview'] });
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    };
    const onStarEarned = () => {
      qc.invalidateQueries({ queryKey: ['stars'] });
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    };
    const onRoomDeleted = () => {
      disconnectSocket();
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('heart:received', onHeart);
    socket.on('presence:update', onRefreshBootstrap);
    socket.on('room:joined', onRefreshBootstrap);
    socket.on('room:updated', onRefreshBootstrap);
    socket.on('participant:updated', onRefreshBootstrap);
    socket.on('mood:updated', onRefreshBootstrap);
    socket.on('message:new', onMessageNew);
    socket.on('star:earned', onStarEarned);
    socket.on('room:deleted', onRoomDeleted);
    setSocketConnected(socket.connected);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('heart:received', onHeart);
      socket.off('presence:update', onRefreshBootstrap);
      socket.off('room:joined', onRefreshBootstrap);
      socket.off('room:updated', onRefreshBootstrap);
      socket.off('participant:updated', onRefreshBootstrap);
      socket.off('mood:updated', onRefreshBootstrap);
      socket.off('message:new', onMessageNew);
      socket.off('star:earned', onStarEarned);
      socket.off('room:deleted', onRoomDeleted);
    };
  }, [authData?.me.id, qc, pushToast, setSocketConnected, triggerHeartBurst]);

  if (bootstrapQuery.isLoading) {
    return (
      <div className="grid min-h-[100dvh] place-items-center p-6 text-center">
        <div className="space-y-2">
          <Mascot animal="cat" color="#C65D7B" pose="bounce" size={84} className="mx-auto" />
          <p className="font-display text-sm font-bold text-[var(--text-muted)]">
            {dict.common.loading}
          </p>
        </div>
      </div>
    );
  }

  if (bootstrapQuery.isError) {
    return (
      <div className="grid min-h-[100dvh] place-items-center p-6 text-center">
        <div className="ls-card max-w-sm p-8">
          <Mascot animal="cat" color="#B9A5DF" pose="sleepy" size={84} className="mx-auto" />
          <h1 className="mt-3 text-xl font-extrabold">{dict.common.offline}</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{dict.common.unknownError}</p>
          <button type="button" className="ls-btn-primary mt-5" onClick={() => bootstrapQuery.refetch()}>
            {dict.common.retry}
          </button>
        </div>
      </div>
    );
  }

  if (!authData) {
    return (
      <>
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
        <OnboardingView
          config={config}
          dict={dict}
          initialInviteCode={initialInviteCode}
          onComplete={() => {
            if (window.location.search.includes('code=')) {
              window.history.replaceState({}, '', '/');
            }
            setTab('home');
            qc.invalidateQueries({ queryKey: ['bootstrap'] });
          }}
        />
      </>
    );
  }

  const renderMain = () => {
    if (tab === 'home') {
      return (
        <HomeView
          data={authData}
          config={config}
          dict={dict}
          onOpenReunionSettings={() => {
            setFocusReunion(true);
            setTab('room');
          }}
        />
      );
    }
    if (tab === 'chat') return <ChatView data={authData} dict={dict} />;
    if (tab === 'memories') return <MemoriesView data={authData} dict={dict} />;
    if (tab === 'room') {
      return (
        <RoomSettingsView
          data={authData}
          dict={dict}
          autoFocusReunion={focusReunion}
          onUpdated={() => qc.invalidateQueries({ queryKey: ['bootstrap'] })}
          onLeftOrDeleted={() => {
            disconnectSocket();
            setFocusReunion(false);
            qc.invalidateQueries({ queryKey: ['bootstrap'] });
          }}
        />
      );
    }

    const back = () => setTogetherView('hub');
    switch (togetherView) {
      case 'touch':
        return <LiveTouchView data={authData} dict={dict} onBack={back} />;
      case 'draw':
        return <DrawingView data={authData} dict={dict} onBack={back} />;
      case 'highfive':
        return <HighFiveView data={authData} dict={dict} onBack={back} />;
      case 'puzzle':
        return <PuzzleView data={authData} dict={dict} onBack={back} />;
      case 'question':
        return <DailyQuestionView data={authData} dict={dict} onBack={back} />;
      case 'plans':
        return <PlansView data={authData} onBack={back} />;
      case 'dates':
        return <DateIdeasView data={authData} dict={dict} onBack={back} />;
      case 'capsules':
        return <TimeCapsulesView data={authData} dict={dict} onBack={back} />;
      case 'openwhen':
        return <OpenWhenView data={authData} dict={dict} onBack={back} />;
      case 'ritual':
        return <EveningRitualView data={authData} dict={dict} onBack={back} />;
      case 'stars':
        return <StarJarView dict={dict} onBack={back} />;
      default:
        return <TogetherHubView data={authData} dict={dict} onSelect={setTogetherView} />;
    }
  };

  return (
    <WorldProvider data={authData} key={authData.me.id}>
    <div className="ls-app min-h-[100dvh] lg:pl-64" data-theme-choice={theme}>
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
      <HeartBurstOverlay triggerKey={heartBurstAt} />

      <main className="ls-main mx-auto w-full max-w-2xl lg:max-w-4xl">
        <ConnectionBanner
          online={online}
          socketConnected={socketConnected}
          offlineText={dict.common.offline}
          reconnectingText={dict.common.reconnecting}
        />
        <Suspense
          fallback={
            <div className="grid min-h-[200px] place-items-center text-sm font-bold text-[var(--text-muted)]">
              {dict.common.loading}
            </div>
          }
        >
          <motion.div
            key={`${tab}-${tab === 'together' ? togetherView : ''}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {renderMain()}
          </motion.div>
        </Suspense>
      </main>

      <AppNavigation
        active={tab}
        onSelect={(next) => {
          setFocusReunion(false);
          setTab(next);
        }}
        dict={dict}
        unreadChat={authData.unreadMessagesCount}
        appName={config.appName}
        tagline={config.tagline}
      />
    </div>
    </WorldProvider>
  );
}
