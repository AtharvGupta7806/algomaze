import { useEffect, useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { ContactPage } from './components/ContactPage';
import { PathfinderVisualizer } from './components/PathfinderVisualizer';
import { WelcomePage } from './components/WelcomePage';
import { AlgorithmId, DEFAULT_VISIBLE_ALGORITHM } from './types';

type PageView = 'welcome' | 'visualizer' | 'contact' | 'about';
export type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'pathfinder-theme';

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Storage may be unavailable
  }
  return 'dark';
}

export default function App() {
  const [view, setView] = useState<PageView>('welcome');
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<AlgorithmId>(
    DEFAULT_VISIBLE_ALGORITHM
  );
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleEnterVisualizer = (algorithm: AlgorithmId) => {
    setSelectedAlgorithm(algorithm);
    setView('visualizer');
  };

  if (view === 'contact') {
    return <ContactPage onBack={() => setView('welcome')} />;
  }

  if (view === 'about') {
    return (
      <AboutPage
        onBack={() => setView('welcome')}
        onOpenContact={() => setView('contact')}
        onEnterVisualizer={handleEnterVisualizer}
      />
    );
  }

  if (view === 'visualizer') {
    return (
      <PathfinderVisualizer
        key={selectedAlgorithm}
        initialAlgorithm={selectedAlgorithm}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBackToWelcome={() => setView('welcome')}
      />
    );
  }

  return (
    <WelcomePage
      onEnterVisualizer={handleEnterVisualizer}
      onOpenContact={() => setView('contact')}
      onOpenAbout={() => setView('about')}
    />
  );
}
