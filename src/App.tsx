import { useState } from 'react';
import { PathfinderVisualizer } from './components/PathfinderVisualizer';
import { WelcomePage } from './components/WelcomePage';

export default function App() {
  const [hasEntered, setHasEntered] = useState(false);

  if (!hasEntered) {
    return <WelcomePage onEnter={() => setHasEntered(true)} />;
  }

  return <PathfinderVisualizer onBackToWelcome={() => setHasEntered(false)} />;
}
