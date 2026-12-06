import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import './App.css';

// Layout
import { CursorHalo } from './components/layout/CursorHalo';
import { ProgressBar } from './components/layout/ProgressBar';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { Guide } from './components/guide/Guide';

// Sections
import { Hero } from './components/sections/Hero';
import { Highlights } from './components/sections/Highlights';
import { Marquee } from './components/sections/Marquee';
import { Projects } from './components/sections/Projects';
import { Skills } from './components/sections/Skills';
import { Experience } from './components/sections/Experience';
import { Education } from './components/sections/Education';
import { Contact } from './components/sections/Contact';

const loadCity = () => import('./components/city/City');
const City = lazy(loadCity);

// Context
import { LanguageProvider } from './context/LanguageContext';

function App() {
  const [cityOpen, setCityOpen] = useState(() => typeof window !== 'undefined' && window.location.hash === '#city');
  const openCity = useCallback(() => {
    window.history.replaceState(null, '', '#city');
    setCityOpen(true);
  }, []);
  const closeCity = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setCityOpen(false);
  }, []);
  // warm up the city code while the browser is idle so the button opens it quickly
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 3000));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(() => { loadCity(); }, { timeout: 6000 });
    return () => cancel(id);
  }, []);
  useEffect(() => {
    window.addEventListener('open-city', openCity);
    return () => window.removeEventListener('open-city', openCity);
  }, [openCity]);

  return (
    <LanguageProvider>
      <div className="site">
        <CursorHalo />
        <ProgressBar />
        <Navbar />
        <Hero />
        <Highlights />
        <Marquee />
        <Projects />
        <Skills />
        <Experience />
        <Education />
        <Contact />
        <Footer />
        {cityOpen ? (
          <Suspense fallback={null}>
            <City onClose={closeCity} />
          </Suspense>
        ) : (
          <Guide />
        )}
      </div>
    </LanguageProvider>
  );
}

export default App;