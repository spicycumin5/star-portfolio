import { Routes, Route, useLocation } from 'react-router-dom'
import { useLayoutEffect } from 'react'
import Nav from './components/Nav'
import StarCanvas from './components/StarCanvas'
import SkyAmbience from './components/SkyAmbience'
import GrassField from './components/GrassField'
import GrassOpening from './components/GrassOpening'
import Home from './pages/Home'
import WorkDetail from './pages/WorkDetail'
import MonthDetail from './pages/MonthDetail'
import About from './pages/About'
import Contact from './pages/Contact'
import NotFound from './pages/NotFound'

function ScrollToTop() {
  const { pathname } = useLocation()
  // Before paint, so a new page never flashes at the old scroll position.
  // Instant, overriding the site-wide smooth scrolling for this jump.
  useLayoutEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <SkyAmbience />
      <StarCanvas />
      <GrassField />
      {/* After the layers it moves, so they're listening when it starts. */}
      <GrassOpening />
      <Nav />
      <ScrollToTop />
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/work/:id" element={<WorkDetail />} />
        <Route path="/work/:id/:month" element={<MonthDetail />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </main>
    </>
  )
}
