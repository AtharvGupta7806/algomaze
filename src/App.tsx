import { useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { ContactPage } from './components/ContactPage';
import { PathfinderVisualizer } from './components/PathfinderVisualizer';
import { WelcomePage } from './components/WelcomePage';
import { AlgorithmId } from './types';

type PageView = 'welcome' | 'visualizer' | 'contact' | 'about';

export default function App() {
  const [view, setView] = useState<PageView>('welcome');
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<AlgorithmId>('astar');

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
